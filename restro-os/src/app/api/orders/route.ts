import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { startOfToday } from "@/lib/time";
import { onOrderCancelled } from "@/lib/inventory";
import { lockTable } from "@/lib/locks";
import { OrderError, insertOrder, orderItemsSchema, priceItems } from "@/lib/create-order";
import { notifyNewOrder } from "@/lib/payments";
import { getRoundInfo } from "@/lib/order-rounds";
import { stationsFor } from "@/lib/kitchen-stations";
import { getTiers, tierFor, visitsOf } from "@/lib/loyalty-tiers";
import { ORDER_SOURCES, ORDER_TYPES, nextTokenTable } from "@/lib/takeaway";

const ORDER_STATUSES: OrderStatus[] = ["AWAITING_PAYMENT", "NEW", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED"];

// Kaunsa status kahan ja sakta hai — COMPLETED/CANCELLED final hain
const NEXT_ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  AWAITING_PAYMENT: [], // payment confirm/cancel /api/payments se hota hai
  NEW: ["ACCEPTED", "PREPARING", "CANCELLED"],
  ACCEPTED: ["PREPARING", "READY", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

// Cancel se paise ka hisaab badalta hai — kitchen/waiter nahi kar sakte
const CAN_CANCEL = ["OWNER", "MANAGER", "CASHIER"];

// GET — Restaurant ke orders lao
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const today = searchParams.get("today");

    // Sirf chuni hui branch ke orders
    const where: Prisma.OrderWhereInput = { restaurantId: ctx.restaurantId, outletId: ctx.outletId };

    if (status && ORDER_STATUSES.includes(status as OrderStatus)) {
      where.status = status as OrderStatus;
    } else {
      // Jinka payment abhi baaki hai wo kitchen/staff list mein nahi — /api/payments mein dikhte hain
      where.status = { not: "AWAITING_PAYMENT" };
    }

    if (today === "true") {
      where.createdAt = { gte: startOfToday() };
    }

    // Polling: pehle sasta check — kuch badla nahi toh poori list (items, addons...) DB se mat lao
    const [stats, restaurant] = await Promise.all([
      db.order.aggregate({ where, _count: { _all: true }, _max: { updatedAt: true } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { kitchenAlertMinutes: true } }),
    ]);
    // Kitchen der alert — itne minute ke baad card laal
    const alertMinutes = restaurant?.kitchenAlertMinutes ?? 15;
    const version = `${stats._count._all}:${stats._max.updatedAt?.getTime() ?? 0}`;
    if (searchParams.get("v") === version) {
      return NextResponse.json({ success: true, unchanged: true, version, role: ctx.role, alertMinutes });
    }

    const orders = await db.order.findMany({
      where,
      include: {
        items: { include: { addons: true } },
        kot: { select: { kotNumber: true } },
        session: {
          include: {
            table: { select: { label: true } },
            customer: { select: { name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    // Sirf chalu orders ke liye — same table ka pehle ka order
    const activeOrders = orders.filter((o) => !["COMPLETED", "CANCELLED"].includes(o.status));
    const [rounds, tiers] = await Promise.all([getRoundInfo(activeOrders), getTiers(ctx.restaurantId)]);
    // Customer ka loyalty level — staff ko card pe "⭐ Gold"
    const visits = tiers.length ? await visitsOf(activeOrders.map((o) => o.session.customerId ?? "")) : new Map<string, number>();
    const tierOf = (customerId: string | null) => (customerId && tiers.length ? tierFor(visits.get(customerId) ?? 0, tiers).current?.name ?? null : null);

    // Kitchen screen ka station filter — dish ki category ka station
    const stations = await stationsFor(db, activeOrders.flatMap((o) => o.items.map((i) => i.menuItemId)));

    const formatted = orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      kotNumber: order.kot?.kotNumber ?? null,
      status: order.status,
      roundNumber: rounds.get(order.id)?.round ?? order.roundNumber,
      earlierItems: rounds.get(order.id)?.earlier ?? [],
      paymentMode: order.paymentMode,
      paidOnline: order.paidOnline,
      sessionId: order.sessionId,
      tableLabel: order.session.table.label,
      customerName: order.session.customer?.name || null,
      customerPhone: order.session.customer?.phone || null,
      tier: tierOf(order.session.customerId),
      specialInstruction: order.specialInstruction,
      subtotal: Number(order.subtotal),
      tax: Number(order.tax),
      total: Number(order.total),
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        name: item.itemName,
        variant: item.variantName,
        quantity: item.quantity,
        price: Number(item.totalPrice),
        instruction: item.specialInstruction,
        addons: item.addons.map((a) => a.addonName),
        parts: item.comboParts,
        station: stations.get(item.menuItemId) ?? "",
      })),
    }));

    return NextResponse.json({ success: true, data: formatted, version, role: ctx.role, alertMinutes });
  } catch (error) {
    console.error("Get orders error:", error);
    return jsonError("Something went wrong", 500);
  }
}

class SettledError extends Error {}

const patchSchema = z.object({
  orderId: z.string().min(1).max(100),
  status: z.enum(ORDER_STATUSES as [OrderStatus, ...OrderStatus[]]),
});

// PATCH — Order status update karo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Order ID and a valid status are required", 400);
    const { orderId, status } = parsed.data;

    if (status === "CANCELLED" && !CAN_CANCEL.includes(ctx.role)) {
      return jsonError("You do not have permission to cancel orders", 403);
    }

    // Verify order belongs to restaurant
    const order = await db.order.findFirst({
      // Ek branch se bandha staff doosri branch ka order nahi chhed sakta (id pata ho tab bhi)
      where: { id: orderId, restaurantId: ctx.restaurantId, ...(ctx.outletLocked ? { outletId: ctx.outletId } : {}) },
      include: { session: { select: { status: true } } },
    });

    if (!order) return jsonError("Order not found", 404);

    if (!NEXT_ALLOWED[order.status].includes(status)) {
      return jsonError(`Order cannot move from ${order.status} to ${status}`, 400);
    }

    if (status === "CANCELLED" && order.session.status !== "ACTIVE") {
      return jsonError("The bill has already been settled — this order can no longer be cancelled", 400);
    }

    // Session yahan close NAHI hota — table ka bill settle karne pe (Billing) hota hai.
    // Warna customer ka doosra round nayi session mein chala jaata tha.
    const updated = await db.$transaction(async (tx) => {
      // Billing settle ke saath takraav na ho — settle ho gaya toh cancel nahi
      await lockTable(tx, order.tableId);
      if (status === "CANCELLED") {
        const session = await tx.diningSession.findUnique({
          where: { id: order.sessionId },
          select: { status: true },
        });
        if (session?.status !== "ACTIVE") throw new SettledError();
      }

      // Optimistic check — do staff ek saath click karein toh double update na ho
      const res = await tx.order.updateMany({
        where: { id: orderId, status: order.status },
        data: { status },
      });
      if (res.count === 0) return null;

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: status,
          changedBy: ctx.userId,
        },
      });

      if (status === "PREPARING") {
        await tx.kOT.updateMany({ where: { orderId }, data: { status: "PREPARING" } });
      } else if (status === "READY" || status === "COMPLETED" || status === "CANCELLED") {
        await tx.kOT.updateMany({ where: { orderId }, data: { status: "COMPLETED" } });
      }

      // Cancel — recipe se ghata maal wapas
      if (status === "CANCELLED") await onOrderCancelled(tx, ctx.restaurantId, orderId, ctx.userId);

      // Cancel hua toh customer ka spend/order count wapas ghatao
      if (status === "CANCELLED" && order.customerId) {
        await tx.customer.update({
          where: { id: order.customerId },
          data: {
            totalOrders: { decrement: 1 },
            totalSpend: { decrement: order.total },
          },
        });
      }

      return tx.order.findUnique({ where: { id: orderId } });
    });

    if (!updated) {
      return jsonError("This order was updated by someone else. Please refresh.", 409);
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof SettledError) {
      return jsonError("The bill has already been settled — this order can no longer be cancelled", 400);
    }
    console.error("Update order error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({
  // Dine-in: table; Parcel / Delivery: takeaway (token apne aap)
  tableId: z.string().min(1).max(100).optional(),
  takeaway: z
    .object({
      type: z.enum(ORDER_TYPES),
      source: z.enum(ORDER_SOURCES).default("WALK_IN"),
      address: z.string().trim().max(300).optional(),
      deliveryCharge: z.number().min(0).max(5000).default(0),
    })
    .optional(),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  specialInstruction: z.string().trim().max(300).optional(),
  items: orderItemsSchema,
  // Offline liya order (net aane pe sync) — device ka id + jab liya tha
  clientRef: z.string().regex(/^[A-Za-z0-9-]{8,64}$/).optional(),
  offlineAt: z.string().datetime().optional(),
});

// Offline order ka samay — max 3 din purana, future nahi
const MAX_OFFLINE_MS = 3 * 86_400_000;
function offlineTime(iso?: string) {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  const now = Date.now();
  if (!Number.isFinite(t) || t > now || now - t > MAX_OFFLINE_MS) return undefined;
  return new Date(t);
}

// Ye offline order pehle hi aa chuka (sync dobara chala) — wahi wapas do
async function existingOffline(restaurantId: string, clientRef: string) {
  const o = await db.order.findUnique({
    where: { clientRef },
    select: { id: true, orderNumber: true, total: true, sessionId: true, restaurantId: true, session: { select: { table: { select: { label: true } } } } },
  });
  if (!o || o.restaurantId !== restaurantId) return null;
  return NextResponse.json({
    success: true,
    data: { orderId: o.id, orderNumber: o.orderNumber, total: Number(o.total), tableLabel: o.session.table.label, sessionId: o.sessionId, duplicate: true },
  });
}

// POST — Staff khud order le (walk-in / phone / bina smartphone wala customer). Seedha kitchen mein.
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("takeorder");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid order", 400);
    const { tableId, takeaway, customerName, customerPhone, specialInstruction, items, clientRef } = parsed.data;
    if (!tableId && !takeaway) return jsonError("Please choose a table", 400);
    if (clientRef) {
      const dup = await existingOffline(ctx.restaurantId, clientRef);
      if (dup) return dup;
    }
    if (takeaway?.type === "DELIVERY" && !takeaway.address) return jsonError("Please enter the delivery address", 400);

    // Parcel / Delivery — naya token (chhupi table)
    const token = takeaway ? await nextTokenTable(ctx.outletId, takeaway.type, takeaway.source) : null;

    // Table isi restaurant ka hona chahiye
    const table = await db.table.findFirst({
      where: { id: token?.id ?? tableId, isActive: true, outletId: ctx.outletId, outlet: { restaurantId: ctx.restaurantId, isActive: true } },
      include: { outlet: { include: { restaurant: { select: { id: true, taxPercent: true } } } } },
    });
    if (!table) return jsonError("Table not found", 404);
    // Token table pe seedha dine-in order nahi (galti se purana token id aaya)
    if (!takeaway && table.kind !== "DINE_IN") return jsonError("Table not found", 404);

    const priced = await priceItems(table.outletId, items, Number(table.outlet.restaurant.taxPercent) || 0, table.outlet.restaurant.id, customerPhone || undefined);
    let order;
    try {
      order = await insertOrder({
        restaurantId: ctx.restaurantId,
        outletId: table.outletId,
        tableId: table.id,
        priced,
        paymentMode: "COUNTER",
        customerName,
        customerPhone,
        specialInstruction,
        createdBy: ctx.userId,
        session: takeaway
          ? { orderType: takeaway.type, source: takeaway.source, deliveryAddress: takeaway.type === "DELIVERY" ? takeaway.address : null, deliveryCharge: takeaway.type === "DELIVERY" ? takeaway.deliveryCharge : 0 }
          : undefined,
        clientRef,
        createdAt: offlineTime(parsed.data.offlineAt),
      });
    } catch (e) {
      // Do sync ek saath — doosra wala pehle ban chuka order lauta de
      if (clientRef && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const dup = await existingOffline(ctx.restaurantId, clientRef);
        if (dup) return dup;
      }
      throw e;
    }

    // Offline order ka KOT us waqt chhap chuka — der se aane pe kitchen mein dobara ghanti nahi
    if (!parsed.data.offlineAt) await notifyNewOrder(order.id);

    return NextResponse.json({
      success: true,
      data: { orderId: order.id, orderNumber: order.orderNumber, total: Number(order.total), tableLabel: table.label, sessionId: order.sessionId },
    });
  } catch (error) {
    if (error instanceof OrderError) return jsonError(error.message, 400);
    console.error("Staff order error:", error);
    return jsonError("Something went wrong", 500);
  }
}
