import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { cleanPhone } from "@/lib/hotel";

// Phone se purana guest — booking form apne aap bhar jaaye
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const phone = cleanPhone(new URL(request.url).searchParams.get("phone"));
    if (!phone) return NextResponse.json({ success: true, data: null });

    const guest = await db.guest.findUnique({
      where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone } },
      include: { _count: { select: { bookings: { where: { status: "CHECKED_OUT" } } } } },
    });
    if (!guest) return NextResponse.json({ success: true, data: null });

    return NextResponse.json({
      success: true,
      data: {
        name: guest.name,
        email: guest.email,
        address: guest.address,
        idType: guest.idType,
        idNumber: guest.idNumber,
        stays: guest._count.bookings,
      },
    });
  } catch (error) {
    console.error("Guest lookup error:", error);
    return jsonError("Something went wrong", 500);
  }
}
