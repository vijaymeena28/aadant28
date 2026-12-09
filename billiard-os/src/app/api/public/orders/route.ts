import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { outletHasAccess } from "@/lib/subscription";
import { outletRef } from "@/lib/outlets";
import { OrderError, insertOrder, orderItemsSchema, priceItems } from "@/lib/create-order";
import { rememberPhone } from "@/lib/customer-proof";
import {
  availableModes,
  createRazorpayOrder,
  getPaymentSettings,
  notifyNewOrder,
  upiPaymentInfo,
} from "@/lib/payments";

const orderSchema = z.object({
  tableQrId: z.string().min(1).max(100),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number")
    .optional(),
  consentGiven: z.boolean().optional(),
  specialInstruction: z.string().trim().max(300).optional(),
  paymentMode: z.enum(["COUNTER", "UPI_DIRECT", "RAZORPAY_OWN", "RAZORPAY_PLATFORM"]).default("COUNTER"),
  items: orderItemsSchema,
});

// GET — Customer apne orders ka status dekhe (same table ki active session)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tableQrId = searchParams.get("tableQrId");
    const ids = (searchParams.get("orderIds") || "").split(",").filter(Boolean).slice(0, 20);

    if (!tableQrId || ids.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const orders = await db.order.findMany({
      where: { id: { in: ids }, session: { table: { qrCodeId: tableQrId } } },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        createdAt: true,
        paymentMode: true,
        paidOnline: true,
        payment: { select: { status: true } },
        items: { select: { itemName: true, variantName: true, quantity: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: orders.map(({ payment, ...o }) => ({
        ...o,
        total: Number(o.total),
        paymentStatus: payment?.status ?? null,
      })),
    });
  } catch (error) {
    console.error("Order status error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const parsed = orderSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid order" },
        { status: 400 }
      );
    }

    const { tableQrId, customerName, customerPhone, consentGiven, specialInstruction, items, paymentMode } =
      parsed.data;

    // Spam rokne ke liye — per IP aur per table limit
    const ip = clientIp(request);
    if (!(await rateLimit(`ip:${ip}`, 15, 60_000)) || !(await rateLimit(`table:${tableQrId}`, 6, 60_000))) {
      return NextResponse.json(
        { success: false, error: "Too many orders. Please try again in a moment." },
        { status: 429 }
      );
    }

    // Table dhundho — sirf active table aur active QR se order hoga
    const table = await db.table.findUnique({
      where: { qrCodeId: tableQrId },
      include: { outlet: { include: { restaurant: true } } },
    });

    if (
      !table ||
      !table.isActive ||
      !table.qrActive ||
      !table.outlet.isActive ||
      !table.outlet.restaurant.isActive
    ) {
      return NextResponse.json(
        { success: false, error: "This QR code is not active right now. Please ask the staff for help." },
        { status: 404 }
      );
    }

    const restaurant = table.outlet.restaurant;
    const outletId = table.outletId;
    const restaurantId = restaurant.id;

    if (!(await outletHasAccess(restaurantId, await outletRef(restaurantId, outletId)))) {
      return NextResponse.json(
        { success: false, error: "Online ordering is not available right now. Please order with the staff." },
        { status: 403 }
      );
    }

    if (restaurant.collectCustomerPhone && !customerPhone) {
      return NextResponse.json(
        { success: false, error: "Mobile number is required" },
        { status: 400 }
      );
    }
    if (restaurant.collectCustomerName && !customerName) {
      return NextResponse.json({ success: false, error: "Name is required" }, { status: 400 });
    }

    // Owner ne ye payment option ON kiya hai ya nahi
    const paySettings = await getPaymentSettings(restaurantId);
    if (!availableModes(paySettings).includes(paymentMode)) {
      return NextResponse.json(
        { success: false, error: "This payment option is not available. Please choose another." },
        { status: 400 }
      );
    }

    const priced = await priceItems(outletId, items, Number(restaurant.taxPercent) || 0, restaurant.id, customerPhone || undefined);
    const total = priced.total;

    const result = await insertOrder({
      restaurantId,
      outletId,
      tableId: table.id,
      priced,
      paymentMode,
      customerName,
      customerPhone,
      consentGiven,
      specialInstruction,
    });

    // Is device ne is number se order kiya — ab "Welcome back" isi device pe dikhega (number daal ke kisi ka naam pata na ho)
    if (customerPhone) await rememberPhone(customerPhone);
    const baseData = {
      orderId: result.id,
      orderNumber: result.orderNumber,
      status: result.status,
      total: Number(result.total),
      items: result.items.length,
      paymentMode,
    };

    if (paymentMode === "COUNTER") {
      await notifyNewOrder(result.id);
      return NextResponse.json({ success: true, data: baseData });
    }

    if (paymentMode === "UPI_DIRECT") {
      const upi = await upiPaymentInfo(paySettings, total, `Order ${result.orderNumber} Table ${table.label}`);
      return NextResponse.json({ success: true, data: { ...baseData, upi } });
    }

    // Razorpay (owner ka ya AADANT28 ka) — fail hua toh order cancel, customer doosra option chune
    try {
      const rzp = await createRazorpayOrder({
        mode: paymentMode,
        settings: paySettings,
        orderId: result.id,
        orderNumber: result.orderNumber,
        amount: total,
      });
      await db.onlinePayment.update({
        where: { orderId: result.id },
        data: { razorpayOrderId: rzp.razorpayOrderId, platformFee: rzp.platformFee },
      });
      return NextResponse.json({
        success: true,
        data: {
          ...baseData,
          razorpay: {
            keyId: rzp.keyId,
            orderId: rzp.razorpayOrderId,
            amount: rzp.amountPaise,
            currency: "INR",
            name: restaurant.name,
          },
        },
      });
    } catch (err) {
      console.error("Razorpay order create error:", err);
      await db.order.update({ where: { id: result.id }, data: { status: "CANCELLED" } });
      await db.onlinePayment.update({ where: { orderId: result.id }, data: { status: "FAILED" } });
      return NextResponse.json(
        { success: false, error: "Online payment is unavailable right now. Please choose another payment option." },
        { status: 502 }
      );
    }
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    console.error("Place order error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
