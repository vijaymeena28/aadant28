import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { tierForPhone } from "@/lib/loyalty-tiers";

// GET ?tableQrId=&phone= — customer ka loyalty level ("Aap Gold member hain") + agla level kitni visit door
export async function GET(request: Request) {
  try {
    if (!(await rateLimit(`member:${clientIp(request)}`, 30, 60_000))) {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }
    const { searchParams } = new URL(request.url);
    const tableQrId = searchParams.get("tableQrId") || "";
    const phone = searchParams.get("phone") || "";
    if (!tableQrId || !/^[6-9]\d{9}$/.test(phone)) return NextResponse.json({ success: true, data: null });
    const table = await db.table.findUnique({ where: { qrCodeId: tableQrId, outlet: { restaurant: { isActive: true } } }, select: { outlet: { select: { restaurantId: true } } } });
    if (!table) return NextResponse.json({ success: true, data: null });

    const m = await tierForPhone(table.outlet.restaurantId, phone);
    if (!m) return NextResponse.json({ success: true, data: null });
    return NextResponse.json({
      success: true,
      data: {
        visits: m.visits,
        tier: m.current ? { name: m.current.name, discountPercent: m.current.discountPercent, maxDiscount: m.current.maxDiscount } : null,
        next: m.next ? { name: m.next.name, discountPercent: m.next.discountPercent, visitsLeft: m.visitsToNext } : null,
      },
    });
  } catch (error) {
    console.error("Member lookup error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
