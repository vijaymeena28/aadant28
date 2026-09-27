import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { nextSeq } from "@/lib/counter";
import { todayKey } from "@/lib/time";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { notifyRestaurant } from "@/lib/push";

// Customer ko dikhane layak error — baaki sab "Something went wrong"
class OrderError extends Error {}

const orderSchema = z.object({
  tableQrId: z.string().min(1).max(100),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Valid 10-digit mobile number daalo")
    .optional(),
  consentGiven: z.boolean().optional(),
  specialInstruction: z.string().trim().max(300).optional(),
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
    .min(1, "Cart khaali hai")
    .max(50, "Ek order mein maximum 50 items"),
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
        items: { select: { itemName: true, variantName: true, quantity: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: orders.map((o) => ({ ...o, total: Number(o.total) })),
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

    const { tableQrId, customerName, customerPhone, consentGiven, specialInstruction, items } =
      parsed.data;

    // Spam rokne ke liye — per IP aur per table limit
    const ip = clientIp(request);
    if (!rateLimit(`ip:${ip}`, 15, 60_000) || !rateLimit(`table:${tableQrId}`, 6, 60_000)) {
      return NextResponse.json(
        { success: false, error: "Bahut zyada orders. Thodi der baad try karo." },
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
        { success: false, error: "Ye QR code abhi active nahi hai. Staff se baat karo." },
        { status: 404 }
      );
    }

    const restaurant = table.outlet.restaurant;
    const outletId = table.outletId;
    const restaurantId = restaurant.id;

    if (restaurant.collectCustomerPhone && !customerPhone) {
      return NextResponse.json(
        { success: false, error: "Mobile number zaroori hai" },
        { status: 400 }
      );
    }
    if (restaurant.collectCustomerName && !customerName) {
      return NextResponse.json({ success: false, error: "Naam zaroori hai" }, { status: 400 });
    }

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
        throw new OrderError("Cart ka koi item ab available nahi hai. Menu refresh karo.");
      }

      let unitPrice = Number(menuItem.basePrice);
      let variantName: string | null = null;

      if (item.variantId) {
        const variant = menuItem.variants.find((v) => v.id === item.variantId && v.isAvailable);
        if (!variant) {
          throw new OrderError(`"${menuItem.name}" ka selected option available nahi hai`);
        }
        unitPrice = Number(variant.price);
        variantName = variant.name;
      }

      let addonTotal = 0;
      const orderAddons = (item.addons || []).map((addon) => {
        const menuAddon = menuItem.addons.find((a) => a.id === addon.addonId && a.isAvailable);
        if (!menuAddon) {
          throw new OrderError(`"${menuItem.name}" ka add-on available nahi hai`);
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
          update: {
            name: customerName || undefined,
            lastVisit: new Date(),
            totalOrders: { increment: 1 },
            totalSpend: { increment: total },
            ...(consentGiven ? { consentGiven: true } : {}),
          },
          create: {
            restaurantId,
            name: customerName || null,
            phone: customerPhone,
            consentGiven: consentGiven || false,
            totalOrders: 1,
            totalSpend: total,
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

      // 4. Order + KOT number — atomic counter (IST date ke hisaab se daily reset)
      const day = todayKey();
      const orderNumber = await nextSeq(tx, `order:${restaurantId}:${day}`);
      const kotNumber = await nextSeq(tx, `kot:${outletId}:${day}`);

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
          items: { create: orderItems },
          statusHistory: { create: { fromStatus: null, toStatus: "NEW" } },
        },
        include: { items: { include: { addons: true } } },
      });

      // 6. KOT banao
      await tx.kOT.create({
        data: {
          kotNumber,
          orderId: order.id,
          outletId,
          tableLabel: table.label,
          items: order.items.map((oi) => ({
            name: oi.itemName,
            variant: oi.variantName,
            qty: oi.quantity,
            addons: oi.addons.map((a) => a.addonName),
            instruction: oi.specialInstruction,
          })),
          instructions: specialInstruction || null,
        },
      });

      return order;
    });

    // Staff ke phone pe notification — fail ho toh bhi order toh ban chuka hai
    await notifyRestaurant(restaurantId, {
      title: `🔔 Naya Order #${result.orderNumber} — Table ${table.label}`,
      body: `${result.items.map((i) => `${i.quantity}× ${i.itemName}`).join(", ")} • ₹${Number(result.total).toFixed(0)}`,
      url: "/dashboard/orders",
      tag: `order-${result.id}`,
    }).catch((err) => console.error("Order push error:", err));

    return NextResponse.json({
      success: true,
      data: {
        orderId: result.id,
        orderNumber: result.orderNumber,
        status: result.status,
        total: Number(result.total),
        items: result.items.length,
      },
    });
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
