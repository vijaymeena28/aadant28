import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { startOfToday } from "@/lib/time";

const round2 = (n: number) => Math.round(n * 100) / 100;

const KITCHEN_PENDING = ["NEW", "ACCEPTED", "PREPARING"];

// Bill ka hisaab — ek hi jagah, taaki preview aur final invoice same rahein
function computeBill(
  subtotal: number,
  discount: number,
  taxPercent: number,
  serviceChargePercent: number
) {
  const safeDiscount = Math.min(Math.max(discount, 0), subtotal);
  const taxable = subtotal - safeDiscount;
  const serviceCharge = round2((taxable * serviceChargePercent) / 100);
  const taxAmount = round2(((taxable + serviceCharge) * taxPercent) / 100);
  const total = round2(taxable + serviceCharge + taxAmount);
  return { subtotal: round2(subtotal), discount: round2(safeDiscount), serviceCharge, taxAmount, total };
}

// Session ke orders se bill items banao (cancelled chhod ke)
async function loadSession(sessionId: string, restaurantId: string) {
  return db.diningSession.findFirst({
    where: { id: sessionId, restaurantId },
    include: {
      table: { select: { label: true } },
      customer: { select: { name: true, phone: true } },
      invoice: true,
      orders: {
        orderBy: { createdAt: "asc" },
        include: { items: { include: { addons: true } } },
      },
    },
  });
}

type LoadedSession = NonNullable<Awaited<ReturnType<typeof loadSession>>>;

function formatSession(
  s: LoadedSession,
  restaurant: { taxPercent: unknown; serviceChargePercent: unknown }
) {
  const billable = s.orders.filter((o) => o.status !== "CANCELLED");
  const subtotal = billable.reduce((sum, o) => sum + Number(o.subtotal), 0);
  return {
    sessionId: s.id,
    status: s.status,
    tableLabel: s.table.label,
    customerName: s.customer?.name || null,
    customerPhone: s.customer?.phone || null,
    startedAt: s.startedAt,
    pendingInKitchen: s.orders.filter((o) => KITCHEN_PENDING.includes(o.status)).length,
    orders: s.orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      total: Number(o.total),
      createdAt: o.createdAt,
    })),
    items: billable.flatMap((o) =>
      o.items.map((i) => ({
        name: i.itemName,
        variant: i.variantName,
        addons: i.addons.map((a) => a.addonName),
        quantity: i.quantity,
        unitPrice: Number(i.totalPrice) / i.quantity,
        total: Number(i.totalPrice),
      }))
    ),
    preview: computeBill(
      subtotal,
      0,
      Number(restaurant.taxPercent) || 0,
      Number(restaurant.serviceChargePercent) || 0
    ),
    invoice: s.invoice
      ? {
          ...s.invoice,
          subtotal: Number(s.invoice.subtotal),
          discount: Number(s.invoice.discount),
          taxPercent: Number(s.invoice.taxPercent),
          taxAmount: Number(s.invoice.taxAmount),
          serviceCharge: Number(s.invoice.serviceCharge),
          total: Number(s.invoice.total),
        }
      : null,
  };
}

// GET — Open tables (active sessions) + aaj ke invoices
//       ?sessionId=... → ek session ka poora bill (print ke liye)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId } });
    if (!restaurant) return jsonError("Restaurant not found", 404);

    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");

    if (sessionId) {
      const s = await loadSession(sessionId, ctx.restaurantId);
      if (!s) return jsonError("Bill not found", 404);
      return NextResponse.json({
        success: true,
        data: {
          ...formatSession(s, restaurant),
          restaurant: {
            name: restaurant.name,
            address: restaurant.address,
            city: restaurant.city,
            phone: restaurant.phone,
            gstNumber: restaurant.gstNumber,
            taxLabel: restaurant.taxLabel,
            taxPercent: Number(restaurant.taxPercent),
            serviceChargePercent: Number(restaurant.serviceChargePercent),
          },
        },
      });
    }

    const activeSessions = await db.diningSession.findMany({
      where: { restaurantId: ctx.restaurantId, status: "ACTIVE" },
      select: { id: true },
      orderBy: { startedAt: "asc" },
    });
    const loaded = await Promise.all(activeSessions.map((s) => loadSession(s.id, ctx.restaurantId)));

    const invoices = await db.invoice.findMany({
      where: { restaurantId: ctx.restaurantId, createdAt: { gte: startOfToday() } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: {
        taxPercent: Number(restaurant.taxPercent),
        serviceChargePercent: Number(restaurant.serviceChargePercent),
        openTables: loaded.filter(Boolean).map((s) => formatSession(s!, restaurant)),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          sessionId: inv.sessionId,
          invoiceNumber: inv.invoiceNumber,
          tableLabel: inv.tableLabel,
          customerName: inv.customerName,
          total: Number(inv.total),
          paymentMethod: inv.paymentMethod,
          paymentStatus: inv.paymentStatus,
          createdAt: inv.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("Get billing error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const settleSchema = z.object({
  sessionId: z.string().min(1),
  discount: z.number().min(0).max(10_000_000).default(0),
  paymentMethod: z.enum(["CASH", "UPI", "CARD", "OTHER"]),
  notes: z.string().trim().max(300).optional(),
});

// POST — Table ka bill settle karo: invoice banao + session close (table free)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = settleSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    }
    const { sessionId, discount, paymentMethod, notes } = parsed.data;

    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId } });
    if (!restaurant) return jsonError("Restaurant not found", 404);

    const s = await loadSession(sessionId, ctx.restaurantId);
    if (!s) return jsonError("Table session not found", 404);
    if (s.status !== "ACTIVE" || s.invoice) return jsonError("Is table ka bill pehle hi ban chuka hai", 409);

    const pending = s.orders.filter((o) => KITCHEN_PENDING.includes(o.status));
    if (pending.length > 0) {
      return jsonError(
        `${pending.length} order abhi kitchen mein hai. Pehle Ready/Complete ya Cancel karo.`,
        400
      );
    }

    const billable = s.orders.filter((o) => o.status !== "CANCELLED");
    const subtotal = billable.reduce((sum, o) => sum + Number(o.subtotal), 0);
    const taxPercent = Number(restaurant.taxPercent) || 0;
    const bill = computeBill(subtotal, discount, taxPercent, Number(restaurant.serviceChargePercent) || 0);

    const result = await db.$transaction(async (tx) => {
      // Double-settle se bachne ke liye — sirf ACTIVE session hi close hoga
      const closed = await tx.diningSession.updateMany({
        where: { id: sessionId, status: "ACTIVE" },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      if (closed.count === 0) return null;

      // Served (READY) orders ko COMPLETED karo
      const ready = s.orders.filter((o) => o.status === "READY");
      for (const o of ready) {
        await tx.order.update({ where: { id: o.id }, data: { status: "COMPLETED" } });
        await tx.orderStatusHistory.create({
          data: { orderId: o.id, fromStatus: "READY", toStatus: "COMPLETED", changedBy: ctx.userId },
        });
      }

      // Saare orders cancel the — koi bill nahi, sirf table free
      if (billable.length === 0) return { invoice: null };

      const seq = await nextSeq(tx, `invoice:${ctx.restaurantId}`);
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: `INV-${String(seq).padStart(5, "0")}`,
          sessionId,
          restaurantId: ctx.restaurantId,
          outletId: s.outletId,
          subtotal: bill.subtotal,
          discount: bill.discount,
          taxLabel: restaurant.taxLabel,
          taxPercent,
          taxAmount: bill.taxAmount,
          serviceCharge: bill.serviceCharge,
          total: bill.total,
          paymentStatus: "PAID",
          paymentMethod,
          paidAt: new Date(),
          restaurantName: restaurant.name,
          restaurantGst: restaurant.gstNumber,
          restaurantAddr: [restaurant.address, restaurant.city].filter(Boolean).join(", ") || null,
          tableLabel: s.table.label,
          customerName: s.customer?.name || null,
          customerPhone: s.customer?.phone || null,
          notes: notes || null,
          createdBy: ctx.userId,
        },
      });
      return { invoice };
    });

    if (!result) return jsonError("Is table ka bill pehle hi ban chuka hai", 409);

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error("Settle bill error:", error);
    return jsonError("Something went wrong", 500);
  }
}
