import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { nextSeq } from "@/lib/counter";
import { todayKey } from "@/lib/time";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { restaurantHasAccess } from "@/lib/subscription";
import {
  activateOrderSideEffects,
  availableModes,
  createRazorpayOrder,
  getPaymentSettings,
  notifyNewOrder,
  upiPaymentInfo,
} from "@/lib/payments";

// Customer ko dikhane layak error — baaki sab "Something went wrong"
class OrderError extends Error {}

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
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1).max(100),
        variantId: z.string().max(100).nullish(),
        quantity: z.number().int().min(1).max(50),
        specialInstruction: z.string().trim().max(200).optional(),
        addons: z
          .array(
            z.object({
              addonId: z.string().min(1).max(100),
              quantity: z.number().int().min(1).max(10).optional(),
            })
          )
          .max(20)
          .optional(),
      })
    )
    .min(1, "Your cart is empty")
    .max(50, "A maximum of 50 items is allowed per order"),
});

const round2 = (n: number) => Math.round(n * 100) / 100;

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
    if (!rateLimit(`ip:${ip}`, 15, 60_000) || !rateLimit(`table:${tableQrId}`, 6, 60_000)) {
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

    if (!(await restaurantHasAccess(restaurantId))) {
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
    const isOnline = paymentMode !== "COUNTER";

    // Menu items ek query mein — aur sirf ISI outlet ke
    const menuItemIds = Array.from(new Set(items.map((i) => i.menuItemId)));
    const menuItems = await db.menuItem.findMany({
      where: { id: { in: menuItemIds }, outletId, isAvailable: true, category: { isActive: true } },
      include: { variants: true, addons: true },
    });
    const menuMap = new Map(menuItems.map((m) => [m.id, m]));

    // Items process karo — prices hamesha database se
    let subtotal = 0;
    const orderItems = items.map((item) => {
      const menuItem = menuMap.get(item.menuItemId);
      if (!menuItem) {
        throw new OrderError("Some items in your cart are no longer available. Please refresh the menu.");
      }

      let unitPrice = Number(menuItem.basePrice);
      let variantName: string | null = null;

      if (item.variantId) {
        const variant = menuItem.variants.find((v) => v.id === item.variantId && v.isAvailable);
        if (!variant) {
          throw new OrderError(`The selected option for "${menuItem.name}" is no longer available`);
        }
        unitPrice = Number(variant.price);
        variantName = variant.name;
      }

      let addonTotal = 0;
      const orderAddons = (item.addons || []).map((addon) => {
        const menuAddon = menuItem.addons.find((a) => a.id === addon.addonId && a.isAvailable);
        if (!menuAddon) {
          throw new OrderError(`An add-on for "${menuItem.name}" is no longer available`);
        }
        const addonQty = addon.quantity || 1;
        addonTotal += Number(menuAddon.price) * addonQty;
        return {
          addonName: menuAddon.name,
          addonPrice: Number(menuAddon.price),
          quantity: addonQty,
        };
      });

      const totalPrice = round2((unitPrice + addonTotal) * item.quantity);
      subtotal += totalPrice;

      return {
        menuItemId: menuItem.id,
        variantId: item.variantId || null,
        itemName: menuItem.name,
        variantName,
        unitPrice,
        quantity: item.quantity,
        totalPrice,
        specialInstruction: item.specialInstruction || null,
        addons: { create: orderAddons },
      };
    });

    subtotal = round2(subtotal);
    const taxPercent = Number(restaurant.taxPercent) || 0;
    const tax = round2((subtotal * taxPercent) / 100);
    const total = round2(subtotal + tax);

    // Transaction mein sab karo — ek bhi fail ho toh sab rollback
    const result = await db.$transaction(async (tx) => {
      // 1. Customer handle karo (agar phone diya hai)
      let customerId: string | null = null;

      if (customerPhone) {
        const customer = await tx.customer.upsert({
          where: { restaurantId_phone: { restaurantId, phone: customerPhone } },
          // totalOrders/totalSpend order kitchen mein jaane pe badhte hain (activateOrderSideEffects)
          update: {
            name: customerName || undefined,
            lastVisit: new Date(),
            ...(consentGiven ? { consentGiven: true } : {}),
          },
          create: {
            restaurantId,
            name: customerName || null,
            phone: customerPhone,
            consentGiven: consentGiven || false,
            totalOrders: 0,
            totalSpend: 0,
          },
        });
        customerId = customer.id;
      }

      // 2. Active dining session dhundho ya nayi banao
      let session = await tx.diningSession.findFirst({
        where: { tableId: table.id, status: "ACTIVE" },
      });

      if (!session) {
        session = await tx.diningSession.create({
          data: { tableId: table.id, outletId, restaurantId, customerId },
        });
      } else if (!session.customerId && customerId) {
        session = await tx.diningSession.update({
          where: { id: session.id },
          data: { customerId },
        });
      }

      // 3. Round number
      const existingOrders = await tx.order.count({ where: { sessionId: session.id } });

      // 4. Order number — atomic counter (IST date ke hisaab se daily reset)
      const orderNumber = await nextSeq(tx, `order:${restaurantId}:${todayKey()}`);
      const initialStatus = isOnline ? "AWAITING_PAYMENT" : "NEW";

      // 5. Order banao
      const order = await tx.order.create({
        data: {
          orderNumber,
          sessionId: session.id,
          outletId,
          restaurantId,
          tableId: table.id,
          customerId,
          roundNumber: existingOrders + 1,
          specialInstruction: specialInstruction || null,
          subtotal,
          tax,
          total,
          status: initialStatus,
          paymentMode,
          items: { create: orderItems },
          statusHistory: { create: { fromStatus: null, toStatus: initialStatus } },
          ...(isOnline
            ? { payment: { create: { restaurantId, mode: paymentMode, amount: total } } }
            : {}),
        },
        include: { items: { include: { addons: true } } },
      });

      // 5. Counter order turant kitchen mein — online order payment ke baad
      if (!isOnline) await activateOrderSideEffects(tx, order.id);

      return order;
    });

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

    // Razorpay (owner ka ya cafora28 ka) — fail hua toh order cancel, customer doosra option chune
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
