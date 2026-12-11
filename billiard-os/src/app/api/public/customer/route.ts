import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { provedPhone } from "@/lib/customer-proof";

// GET ?tableQrId=&phone= — "Welcome back Rahul · Your usual" ke liye.
// Sirf pehla naam aur pasand ki dishes (jo abhi available hain) — koi aur personal data nahi.
// Phone customer ke apne phone mein yaad rehta hai (pichhli baar order/stamp check pe daala tha).
export async function GET(request: Request) {
  try {
    if (!(await rateLimit(`cust:${clientIp(request)}`, 30, 60_000))) {
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }
    const { searchParams } = new URL(request.url);
    const tableQrId = searchParams.get("tableQrId") || "";
    const phone = searchParams.get("phone") || "";
    if (!tableQrId || !/^[6-9]\d{9}$/.test(phone)) return NextResponse.json({ success: true, data: null });

    const table = await db.table.findUnique({ where: { qrCodeId: tableQrId, outlet: { restaurant: { isActive: true } } }, include: { outlet: true } });
    if (!table) return NextResponse.json({ success: true, data: null });

    const customer = await db.customer.findUnique({
      where: { restaurantId_phone: { restaurantId: table.outlet.restaurantId, phone } },
      select: { id: true, name: true },
    });
    if (!customer) return NextResponse.json({ success: true, data: null });
    // Naam aur pasand sirf usi device ko jisne is number se pehle order kiya — warna koi bhi table QR se number daal ke dekh leta
    if (!(await provedPhone(phone))) return NextResponse.json({ success: true, data: null });

    // Pichhle 20 orders — sabse zyada mangwayi dishes (har dish ka sabse aam variant)
    const orders = await db.order.findMany({
      where: { customerId: customer.id, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { items: { select: { menuItemId: true, variantId: true, quantity: true } } },
    });
    if (orders.length === 0) return NextResponse.json({ success: true, data: null });

    const score = new Map<string, { n: number; variants: Map<string, number> }>();
    for (const o of orders) {
      for (const i of o.items) {
        const e = score.get(i.menuItemId) ?? { n: 0, variants: new Map() };
        e.n += i.quantity;
        const v = i.variantId ?? "";
        e.variants.set(v, (e.variants.get(v) ?? 0) + 1);
        score.set(i.menuItemId, e);
      }
    }
    const ranked = Array.from(score.entries()).sort((a, b) => b[1].n - a[1].n).map(([id]) => id);

    const menu = await db.menuItem.findMany({
      where: { id: { in: ranked }, outletId: table.outletId, isAvailable: true, category: { isActive: true } },
      select: { id: true, variants: { where: { isAvailable: true }, select: { id: true } } },
    });
    const ok = new Map(menu.map((m) => [m.id, new Set(m.variants.map((v) => v.id))]));
    const usual = ranked
      .filter((id) => ok.has(id))
      .slice(0, 3)
      .map((id) => {
        const vs = ok.get(id)!;
        // Pehle wala variant ab bhi ho toh wahi, warna pehla available (variant wali dish ho toh)
        const fav = Array.from(score.get(id)!.variants.entries()).sort((a, b) => b[1] - a[1]).map(([v]) => v).find((v) => v && vs.has(v));
        return { menuItemId: id, variantId: fav ?? (vs.size ? Array.from(vs)[0] : null) };
      });

    const firstName = (customer.name || "").trim().split(/\s+/)[0] || null;
    return NextResponse.json({ success: true, data: { name: firstName, usual } });
  } catch (error) {
    console.error("Public customer error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
