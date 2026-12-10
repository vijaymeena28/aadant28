import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { QR_ORDER_STATUSES, qrOrderJson, type QrTableSnapshot } from "@/lib/qr-orders";

// GET — Saare printed QR orders (?status=) ya ek order ke QR images (?id=&cards=1)
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { searchParams } = new URL(request.url);

    const id = searchParams.get("id");
    if (id && searchParams.get("cards")) {
      const order = await db.qrOrder.findUnique({ where: { id } });
      if (!order) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      const restaurant = await db.restaurant.findUnique({ where: { id: order.restaurantId }, select: { name: true } });
      // Order ke waqt ka QR link — printing ke liye
      const cards = await Promise.all(
        (order.tables as QrTableSnapshot[]).map(async (t) => ({
          ...t,
          qrImage: await QRCode.toDataURL(t.qrUrl, { width: 600, margin: 2, errorCorrectionLevel: "H" }),
        }))
      );
      return NextResponse.json({ success: true, data: { restaurantName: restaurant?.name ?? "", cards } });
    }

    const status = searchParams.get("status");
    const orders = await db.qrOrder.findMany({
      where: status && (QR_ORDER_STATUSES as readonly string[]).includes(status) ? { status: status as (typeof QR_ORDER_STATUSES)[number] } : {},
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    const restaurants = await db.restaurant.findMany({
      where: { id: { in: Array.from(new Set(orders.map((o) => o.restaurantId))) } },
      select: { id: true, name: true, city: true },
    });

    return NextResponse.json({
      success: true,
      data: orders.map((o) => ({
        ...qrOrderJson(o),
        restaurant: restaurants.find((r) => r.id === o.restaurantId) ?? null,
      })),
    });
  } catch (error) {
    console.error("Admin QR orders error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// Admin order aage badhata hai — PAID → IN_PROGRESS → SHIPPED → COMPLETED → CLOSED
const NEXT: Record<string, string[]> = {
  PENDING_PAYMENT: ["CANCELLED"],
  PAID: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["SHIPPED", "COMPLETED", "CANCELLED"],
  SHIPPED: ["COMPLETED"],
  COMPLETED: ["CLOSED"],
  CLOSED: [],
  CANCELLED: [],
};

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(QR_ORDER_STATUSES).optional(),
  trackingInfo: z.string().trim().max(200).optional(),
  adminNote: z.string().trim().max(500).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    const { id, status, trackingInfo, adminNote } = parsed.data;

    const order = await db.qrOrder.findUnique({ where: { id } });
    if (!order) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    if (status && status !== order.status && !NEXT[order.status].includes(status)) {
      return NextResponse.json({ success: false, error: `Cannot move from ${order.status} to ${status}` }, { status: 400 });
    }

    await db.qrOrder.update({
      where: { id },
      data: {
        status: status ?? undefined,
        trackingInfo: trackingInfo ?? undefined,
        adminNote: adminNote ?? undefined,
      },
    });
    await logAdmin(request, auth.admin.id, "QR_ORDER_UPDATE", "QrOrder", id, { from: order.status, status: status ?? null, trackingInfo: trackingInfo ?? null, adminNote: adminNote ?? null }, order.restaurantId ?? null);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin QR order update error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
