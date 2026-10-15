import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError, getOutlet } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { platformClient, platformReady, verifyPlatformCheckout } from "@/lib/payments";
import { markQrOrderPaid, qrOrderJson, type QrTableSnapshot } from "@/lib/qr-orders";

function qrUrlFor(slug: string, qrCodeId: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${base}/billiard/r/${slug}/table/${qrCodeId}`;
}

// GET — Printed QR ke items + meri tables + mere purane orders
export async function GET() {
  try {
    const auth = await requireAuth("qrorders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const outlet = await getOutlet(ctx.restaurantId, ctx.outletId);
    const [products, tables, orders, restaurant] = await Promise.all([
      db.qrProduct.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      outlet
        ? db.table.findMany({
            where: { outletId: outlet.id, isActive: true, kind: "DINE_IN" },
            include: { diningArea: { select: { name: true } } },
            orderBy: { label: "asc" },
          })
        : [],
      db.qrOrder.findMany({ where: { restaurantId: ctx.restaurantId }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true, phone: true, address: true, city: true } }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        paymentsAvailable: platformReady(),
        restaurant,
        products: products.map((p) => ({ id: p.id, name: p.name, description: p.description, price: Number(p.price) })),
        tables: tables.map((t) => ({ id: t.id, label: t.label, areaName: t.diningArea.name })),
        orders: orders.filter((o) => o.status !== "PENDING_PAYMENT").map(qrOrderJson),
      },
    });
  } catch (error) {
    console.error("Get QR orders error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({
  productId: z.string().min(1),
  tableIds: z.array(z.string().min(1)).min(1, "Choose at least one table").max(500),
  shipName: z.string().trim().min(2, "Please enter a name for delivery").max(80),
  shipPhone: z.string().trim().regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number"),
  shipAddress: z.string().trim().min(5, "Please enter the delivery address").max(300),
  shipCity: z.string().trim().min(2, "Please enter the city").max(60),
  shipPincode: z.string().trim().regex(/^\d{6}$/, "Please enter a valid 6-digit PIN code"),
});

// POST — Order banao + Razorpay order (payment ke baad hi admin ko dikhega)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("qrorders");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!platformReady()) return jsonError("Online payments are not set up yet. Please try again later.", 503);

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid order", 400);
    const body = parsed.data;

    const product = await db.qrProduct.findFirst({ where: { id: body.productId, isActive: true } });
    if (!product) return jsonError("This item is not available", 400);

    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId } });
    const outlet = await getOutlet(ctx.restaurantId, ctx.outletId);
    if (!restaurant || !outlet) return jsonError("Restaurant not found", 404);

    const tables = await db.table.findMany({
      where: { id: { in: Array.from(new Set(body.tableIds)) }, outletId: outlet.id, isActive: true, kind: "DINE_IN" },
      include: { diningArea: { select: { name: true } } },
    });
    if (tables.length === 0) return jsonError("Choose at least one table", 400);

    const snapshot: QrTableSnapshot[] = tables.map((t) => ({
      tableId: t.id,
      label: t.label,
      areaName: t.diningArea.name,
      qrUrl: qrUrlFor(restaurant.slug, t.qrCodeId),
    }));
    const unitPrice = Number(product.price);
    const total = Math.round(unitPrice * tables.length * 100) / 100;

    const order = await db.$transaction(async (tx) => {
      const orderNumber = await nextSeq(tx, "qrorder");
      return tx.qrOrder.create({
        data: {
          orderNumber,
          restaurantId: ctx.restaurantId,
          userId: ctx.userId,
          productId: product.id,
          productName: product.name,
          unitPrice,
          quantity: tables.length,
          total,
          tables: snapshot,
          shipName: body.shipName,
          shipPhone: body.shipPhone,
          shipAddress: body.shipAddress,
          shipCity: body.shipCity,
          shipPincode: body.shipPincode,
        },
      });
    });

    const rzp = await platformClient().orders.create({
      amount: Math.round(total * 100),
      currency: "INR",
      receipt: `qr_${order.orderNumber}`,
      notes: { type: "qr_order", qrOrderId: order.id, restaurantId: ctx.restaurantId },
    });
    await db.qrOrder.update({ where: { id: order.id }, data: { razorpayOrderId: rzp.id } });

    return NextResponse.json({
      success: true,
      data: {
        qrOrderId: order.id,
        orderNumber: order.orderNumber,
        keyId: process.env.RAZORPAY_KEY_ID,
        razorpayOrderId: rzp.id,
        amount: Math.round(total * 100),
        currency: "INR",
        restaurantName: restaurant.name,
      },
    });
  } catch (error) {
    console.error("Create QR order error:", error);
    return jsonError("Could not start the payment. Please try again.", 500);
  }
}

const verifySchema = z.object({
  qrOrderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

// PATCH — Payment verify → PAID (admin panel mein dikhne lagta hai)
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("qrorders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = verifySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid payment details", 400);
    const b = parsed.data;

    const order = await db.qrOrder.findFirst({ where: { id: b.qrOrderId, restaurantId: ctx.restaurantId } });
    if (!order || order.razorpayOrderId !== b.razorpayOrderId) return jsonError("Order not found", 404);
    if (!verifyPlatformCheckout(b.razorpayOrderId, b.razorpayPaymentId, b.razorpaySignature)) {
      return jsonError("Payment verification failed", 400);
    }

    await markQrOrderPaid(b.razorpayOrderId, b.razorpayPaymentId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Verify QR order error:", error);
    return jsonError("Something went wrong", 500);
  }
}
