import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { cardState, getProgram } from "@/lib/loyalty";

// GET ?tableQrId=&phone= — Customer apna stamp card dekhe (sirf stamps, koi aur personal data nahi)
export async function GET(request: Request) {
  try {
    if (!(await rateLimit(`loyalty:${clientIp(request)}`, 30, 60_000))) {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }
    const { searchParams } = new URL(request.url);
    const tableQrId = searchParams.get("tableQrId") || "";
    const phone = searchParams.get("phone") || "";
    if (!/^[6-9]\d{9}$/.test(phone) || !tableQrId) {
      return NextResponse.json({ success: true, data: null });
    }

    const table = await db.table.findUnique({ where: { qrCodeId: tableQrId }, include: { outlet: true } });
    if (!table) return NextResponse.json({ success: true, data: null });
    const restaurantId = table.outlet.restaurantId;

    const program = await getProgram(restaurantId);
    if (!program.enabled) return NextResponse.json({ success: true, data: null });

    const customer = await db.customer.findUnique({
      where: { restaurantId_phone: { restaurantId, phone } },
      select: { id: true },
    });
    const state = customer ? await cardState(restaurantId, customer.id) : null;

    return NextResponse.json({
      success: true,
      data: {
        cardName: program.cardName,
        stampIcon: program.stampIcon,
        stamps: state?.stamps ?? 0,
        size: state?.size ?? 0,
        rewards: (state?.rewards ?? []).map((r) => ({
          title: r.title,
          stampsRequired: r.stampsRequired,
          unlocked: r.unlocked,
          redeemed: r.redeemed,
        })),
      },
    });
  } catch (error) {
    console.error("Public loyalty error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
