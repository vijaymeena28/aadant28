import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { lockTable } from "@/lib/locks";
import { getPaymentSettings, upiPaymentInfo } from "@/lib/payments";
import { startOfToday } from "@/lib/time";
import { onBillSettled } from "@/lib/inventory";
import { counterParts, mainMethod, paymentLabel } from "@/lib/invoice-payments";
import {
  addStamp,
  cardState,
  getActiveRewards,
  getProgram,
  LoyaltyError,
  redeemReward,
  rewardDiscount,
} from "@/lib/loyalty";

const round2 = (n: number) => Math.round(n * 100) / 100;

const KITCHEN_PENDING = ["NEW", "ACCEPTED", "PREPARING"];

// Settle ke beech table pe naya order aa gaya / status badla — staff bill dobara dekhe
class BillChangedError extends Error {}

const ordersFingerprint = (orders: { id: string; status: string; paidOnline: boolean }[]) =>
  orders
    .map((o) => `${o.id}:${o.status}:${o.paidOnline}`)
    .sort()
    .join("|");

// Bill ka hisaab — ek hi jagah, taaki preview aur final invoice same rahein
// Delivery charge (delivery order) — service charge jaisa: GST uspe bhi
function computeBill(
  subtotal: number,
  discount: number,
  taxPercent: number,
  serviceChargePercent: number,
  deliveryCharge = 0
) {
  const safeDiscount = Math.min(Math.max(discount, 0), subtotal);
  const taxable = subtotal - safeDiscount;
  const serviceCharge = round2((taxable * serviceChargePercent) / 100);
  const delivery = round2(Math.max(0, deliveryCharge));
  const taxAmount = round2(((taxable + serviceCharge + delivery) * taxPercent) / 100);
  const total = round2(taxable + serviceCharge + delivery + taxAmount);
  return { subtotal: round2(subtotal), discount: round2(safeDiscount), serviceCharge, deliveryCharge: delivery, taxAmount, total };
}

type BillOrder = {
  status: string;
  paidOnline: boolean;
  subtotal: unknown;
  discount: unknown;
  tax: unknown;
  total: unknown;
};

// Online paid orders ka paisa aa chuka hai — discount/service charge sirf baaki (counter) hisse pe
function splitAmounts<T extends BillOrder>(orders: T[]) {
  const billable = orders.filter((o) => o.status !== "CANCELLED" && o.status !== "AWAITING_PAYMENT");
  const paid = billable.filter((o) => o.paidOnline);
  const unpaid = billable.filter((o) => !o.paidOnline);
  const sum = (list: BillOrder[], key: "subtotal" | "discount" | "tax" | "total") =>
    round2(list.reduce((acc, o) => acc + Number(o[key] ?? 0), 0));
  return {
    billable,
    paidSubtotal: sum(paid, "subtotal"),
    paidTax: sum(paid, "tax"),
    paidTotal: sum(paid, "total"),
    unpaidSubtotal: sum(unpaid, "subtotal"),
    // Offer (Happy Hour waghera) ki chhoot — order banate waqt hi kat chuki
    unpaidOffer: sum(unpaid, "discount"),
    offerDiscount: sum(billable, "discount"),
  };
}

function computeInvoice(
  orders: BillOrder[],
  discount: number,
  taxPercent: number,
  serviceChargePercent: number,
  deliveryCharge = 0
) {
  const a = splitAmounts(orders);
  // Baaki hissa = items − offer ki chhoot; staff ka discount/service charge/delivery/tax uske upar
  const due = computeBill(round2(a.unpaidSubtotal - a.unpaidOffer), discount, taxPercent, serviceChargePercent, deliveryCharge);
  return {
    subtotal: round2(a.paidSubtotal + a.unpaidSubtotal),
    // Invoice ka discount = offer + staff/reward ka discount
    discount: round2(due.discount + a.offerDiscount),
    serviceCharge: due.serviceCharge,
    deliveryCharge: due.deliveryCharge,
    taxAmount: round2(a.paidTax + due.taxAmount),
    paidOnline: a.paidTotal,
    due: due.total,
    total: round2(a.paidTotal + due.total),
  };
}

// Bill ke liye session ka poora data — table, customer, invoice, orders + items
const sessionInclude = {
  table: { select: { label: true } },
  customer: { select: { name: true, phone: true } },
  invoice: true,
  orders: {
    orderBy: { createdAt: "asc" },
    include: { items: { include: { addons: true } }, payment: { select: { status: true } } },
  },
} satisfies Prisma.DiningSessionInclude;

// Session ke orders se bill items banao (cancelled chhod ke)
// outletId diya ho (branch se bandha staff) toh sirf usi branch ka bill
async function loadSession(sessionId: string, restaurantId: string, outletId?: string) {
  return db.diningSession.findFirst({
    where: { id: sessionId, restaurantId, ...(outletId ? { outletId } : {}) },
    include: sessionInclude,
  });
}

type LoadedSession = NonNullable<Awaited<ReturnType<typeof loadSession>>>;

function formatSession(
  s: LoadedSession,
  restaurant: { taxPercent: unknown; serviceChargePercent: unknown }
) {
  const amounts = splitAmounts(s.orders);
  const billable = amounts.billable;
  return {
    sessionId: s.id,
    status: s.status,
    tableLabel: s.table.label,
    // Parcel / Delivery
    orderType: s.orderType,
    source: s.source,
    deliveryAddress: s.deliveryAddress,
    deliveryCharge: Number(s.deliveryCharge),
    customerName: s.customer?.name || null,
    customerPhone: s.customer?.phone || null,
    startedAt: s.startedAt,
    pendingInKitchen: s.orders.filter((o) => KITCHEN_PENDING.includes(o.status)).length,
    // UPI: customer ne paid bataya, owner ne abhi verify nahi kiya
    awaitingVerification: s.orders.filter(
      (o) => o.status === "AWAITING_PAYMENT" && o.payment?.status === "CLAIMED"
    ).length,
    orders: s.orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      paidOnline: o.paidOnline,
      total: Number(o.total),
      createdAt: o.createdAt,
    })),
    amounts: {
      paidSubtotal: amounts.paidSubtotal,
      paidTax: amounts.paidTax,
      paidTotal: amounts.paidTotal,
      unpaidSubtotal: amounts.unpaidSubtotal,
      unpaidOffer: amounts.unpaidOffer,
      offerDiscount: amounts.offerDiscount,
      offerNames: Array.from(new Set(billable.map((o) => o.offerName).filter((n): n is string => !!n))),
    },
    // round = table pe kaunsa order (1 = pehla) — settle screen pe "Round 2" alag dikhe
    items: billable.flatMap((o, idx) =>
      o.items.map((i) => ({
        round: idx + 1,
        name: i.itemName,
        variant: i.variantName,
        addons: i.addons.map((a) => a.addonName),
        quantity: i.quantity,
        unitPrice: Number(i.totalPrice) / i.quantity,
        total: Number(i.totalPrice),
        paidOnline: o.paidOnline,
      }))
    ),
    preview: computeInvoice(
      s.orders,
      0,
      Number(restaurant.taxPercent) || 0,
      Number(restaurant.serviceChargePercent) || 0,
      Number(s.deliveryCharge)
    ),
    invoice: s.invoice
      ? {
          ...s.invoice,
          subtotal: Number(s.invoice.subtotal),
          discount: Number(s.invoice.discount),
          taxPercent: Number(s.invoice.taxPercent),
          taxAmount: Number(s.invoice.taxAmount),
          serviceCharge: Number(s.invoice.serviceCharge),
          paidOnline: Number(s.invoice.paidOnline),
          total: Number(s.invoice.total),
          paymentLabel: paymentLabel(s.invoice),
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

    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");

    if (sessionId) {
      const [restaurant, s] = await Promise.all([
        db.restaurant.findUnique({ where: { id: ctx.restaurantId } }),
        loadSession(sessionId, ctx.restaurantId, ctx.outletLocked ? ctx.outletId : undefined),
      ]);
      if (!restaurant) return jsonError("Restaurant not found", 404);
      if (!s) return jsonError("Bill not found", 404);

      // Settle se pehle ka bill (customer ko dikhane/UPI se pay karane ke liye) — discount modal se aata hai
      let draft = null;
      if (!s.invoice && s.status === "ACTIVE") {
        const discount = Math.max(0, Number(searchParams.get("discount")) || 0);
        const bill = computeInvoice(
          s.orders,
          discount,
          Number(restaurant.taxPercent) || 0,
          Number(restaurant.serviceChargePercent) || 0,
          Number(s.deliveryCharge)
        );
        const pay = await getPaymentSettings(ctx.restaurantId);
        const upi =
          pay?.upiEnabled && pay.upiId && bill.due > 0
            ? await upiPaymentInfo(pay, bill.due, `Table ${s.table.label} bill`)
            : null;
        draft = { ...bill, upi: upi ? { qr: upi.qr, upiId: upi.upiId, payeeName: upi.payeeName } : null };
      }

      return NextResponse.json({
        success: true,
        data: {
          ...formatSession(s, restaurant),
          draft,
          restaurant: {
            name: restaurant.name,
            logo: restaurant.logo,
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

    // Saari open tables ek hi query mein (pehle har table ki alag query thi — N+1)
    const [restaurant, sessions, invoices, program, rewards] = await Promise.all([
      db.restaurant.findUnique({ where: { id: ctx.restaurantId } }),
      db.diningSession.findMany({
        where: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, status: "ACTIVE" },
        include: sessionInclude,
        orderBy: { startedAt: "asc" },
      }),
      db.invoice.findMany({
        where: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, createdAt: { gte: startOfToday() } },
        orderBy: { createdAt: "desc" },
      }),
      getProgram(ctx.restaurantId),
      getActiveRewards(ctx.restaurantId),
    ]);
    if (!restaurant) return jsonError("Restaurant not found", 404);

    return NextResponse.json({
      success: true,
      data: {
        taxPercent: Number(restaurant.taxPercent),
        serviceChargePercent: Number(restaurant.serviceChargePercent),
        openTables: await Promise.all(
          sessions.map(async (s) => ({
            ...formatSession(s, restaurant),
            loyalty: await loyaltyForSession(s, program, rewards),
          }))
        ),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          sessionId: inv.sessionId,
          invoiceNumber: inv.invoiceNumber,
          tableLabel: inv.tableLabel,
          customerName: inv.customerName,
          customerPhone: inv.customerPhone,
          total: Number(inv.total),
          paymentMethod: inv.paymentMethod,
          paymentLabel: paymentLabel(inv),
          parts: counterParts(inv),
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
  // Split — kai tareeke se (₹500 cash + ₹700 UPI); jod = baaki rakam
  payments: z
    .array(z.object({ method: z.enum(["CASH", "UPI", "CARD", "OTHER"]), amount: z.number().positive().max(10_000_000) }))
    .min(2)
    .max(12)
    .optional(),
  notes: z.string().trim().max(300).optional(),
  rewardId: z.string().min(1).optional(),
  // Kitchen mein pending orders served ho chuke — settle ke saath hi unhe complete kar do
  markServed: z.boolean().default(false),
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
    const { sessionId, discount, paymentMethod, notes, rewardId, markServed, payments } = parsed.data;

    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId } });
    if (!restaurant) return jsonError("Restaurant not found", 404);

    const s = await loadSession(sessionId, ctx.restaurantId, ctx.outletLocked ? ctx.outletId : undefined);
    if (!s) return jsonError("Table session not found", 404);
    if (s.status !== "ACTIVE" || s.invoice) return jsonError("The bill for this table has already been settled", 409);

    const pending = s.orders.filter((o) => KITCHEN_PENDING.includes(o.status));
    if (pending.length > 0 && !markServed) {
      return jsonError(
        `${pending.length} order(s) still in the kitchen. Mark them Ready/Complete or cancel them first.`,
        400
      );
    }

    const verifying = s.orders.filter((o) => o.status === "AWAITING_PAYMENT" && o.payment?.status === "CLAIMED");
    if (verifying.length > 0) {
      return jsonError("A UPI payment for this table is waiting for verification. Please confirm it first.", 400);
    }

    const split = splitAmounts(s.orders);
    const billable = split.billable;
    const taxPercent = Number(restaurant.taxPercent) || 0;

    // Loyalty reward — uski chhoot bill ke discount mein judti hai
    let reward: { id: string; title: string; discount: number } | null = null;
    if (rewardId) {
      if (!s.customerId) return jsonError("Add the customer's phone number to use a reward", 400);
      const r = (await getActiveRewards(ctx.restaurantId)).find((x) => x.id === rewardId);
      if (!r) return jsonError("This reward is not available", 400);
      reward = { id: r.id, title: r.title, discount: await rewardDiscount(r, round2(split.unpaidSubtotal - split.unpaidOffer)) };
    }

    // `discount` = sirf haath se diya discount (reward ki chhoot upar alag judti hai). Game ki tarah sirf owner/manager
    // de sakte hain; cashier 100% discount de ke cash rakh leta
    const manualDiscount = round2(Math.max(0, discount));
    if (manualDiscount > 0.5 && ctx.role !== "OWNER" && ctx.role !== "MANAGER") {
      return jsonError("Only the owner or manager can give a discount", 403);
    }

    const bill = computeInvoice(
      s.orders,
      discount + (reward?.discount ?? 0),
      taxPercent,
      Number(restaurant.serviceChargePercent) || 0,
      Number(s.deliveryCharge)
    );

    // Split ke hisson ka jod = baaki rakam (galat jod pe bill nahi banta)
    const splitPay = payments && bill.due > 0 ? payments.map((p) => ({ method: p.method, amount: round2(p.amount) })) : null;
    if (splitPay) {
      const sum = round2(splitPay.reduce((a, p) => a + p.amount, 0));
      if (Math.abs(sum - bill.due) > 0.5) {
        return jsonError(`Split amounts add up to ₹${sum.toFixed(2)} but the bill is ₹${bill.due.toFixed(2)}`, 400);
      }
    }

    const result = await db.$transaction(async (tx) => {
      // Customer ka naya order isi table pe ek saath na bane — lock ke baad orders dobara check
      await lockTable(tx, s.tableId);
      const fresh = await tx.order.findMany({
        where: { sessionId },
        select: { id: true, status: true, paidOnline: true },
      });
      if (ordersFingerprint(fresh) !== ordersFingerprint(s.orders)) throw new BillChangedError();

      // Double-settle se bachne ke liye — sirf ACTIVE session hi close hoga
      const closed = await tx.diningSession.updateMany({
        where: { id: sessionId, status: "ACTIVE" },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      if (closed.count === 0) return null;

      // Served (READY) orders ko COMPLETED karo — markServed pe kitchen wale bhi
      const ready = s.orders.filter(
        (o) => o.status === "READY" || (markServed && KITCHEN_PENDING.includes(o.status))
      );
      // Ek saath (pehle har order ke 2 alag round-trip)
      if (ready.length > 0) {
        await tx.order.updateMany({ where: { id: { in: ready.map((o) => o.id) } }, data: { status: "COMPLETED" } });
        await tx.orderStatusHistory.createMany({
          data: ready.map((o) => ({ orderId: o.id, fromStatus: o.status, toStatus: "COMPLETED" as const, changedBy: ctx.userId })),
        });
      }
      if (markServed && pending.length > 0) {
        await tx.kOT.updateMany({
          where: { orderId: { in: pending.map((o) => o.id) } },
          data: { status: "COMPLETED" },
        });
      }

      // Adhoore online payment wale orders (customer ne pay nahi kiya) — cancel
      const abandoned = s.orders.filter((o) => o.status === "AWAITING_PAYMENT");
      if (abandoned.length > 0) {
        const ids = abandoned.map((o) => o.id);
        await tx.order.updateMany({ where: { id: { in: ids } }, data: { status: "CANCELLED" } });
        await tx.onlinePayment.updateMany({
          where: { orderId: { in: ids }, status: { in: ["CREATED", "FAILED"] } },
          data: { status: "CANCELLED" },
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
          deliveryCharge: bill.deliveryCharge,
          orderType: s.orderType,
          source: s.source,
          total: bill.total,
          paidOnline: bill.paidOnline,
          paymentStatus: "PAID",
          // Poora bill online pay ho chuka toh ONLINE, warna counter pe liya gaya method
          paymentMethod: bill.due > 0 ? (splitPay ? mainMethod(splitPay) : paymentMethod) : "ONLINE",
          ...(splitPay ? { payments: splitPay } : {}),
          paidAt: new Date(),
          restaurantName: restaurant.name,
          restaurantGst: restaurant.gstNumber,
          restaurantAddr: [restaurant.address, restaurant.city].filter(Boolean).join(", ") || null,
          tableLabel: s.table.label,
          customerName: s.customer?.name || null,
          customerPhone: s.customer?.phone || null,
          notes: [notes, reward ? `Reward: ${reward.title}` : null].filter(Boolean).join(" · ") || null,
          createdBy: ctx.userId,
        },
      });

      // Pehle reward (card reset ho sakta hai), phir is visit ka stamp
      if (reward && s.customerId) {
        await redeemReward(tx, {
          restaurantId: ctx.restaurantId,
          customerId: s.customerId,
          rewardId: reward.id,
          discount: Math.min(reward.discount, bill.discount),
          invoiceId: invoice.id,
          redeemedBy: ctx.userId,
        });
      }

      // Inventory: owner ne "bill settle pe" chuna ho toh ab maal ghatao
      await onBillSettled(tx, ctx.restaurantId, billable.map((o) => o.id), ctx.userId);

      let stamp = null;
      if (s.customerId) {
        const program = await getProgram(ctx.restaurantId, tx);
        if (program.enabled && bill.total >= program.minBillAmount) {
          stamp = await addStamp(tx, {
            restaurantId: ctx.restaurantId,
            customerId: s.customerId,
            source: "AUTO",
            invoiceId: invoice.id,
            givenBy: ctx.userId,
          });
        }
      }

      return { invoice, stamp };
    });

    if (!result) return jsonError("The bill for this table has already been settled", 409);
    // Discount ka record — game discount ki tarah, kisne kitna diya
    if (manualDiscount > 0.5) {
      await db.auditLog.create({
        data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "BILL_DISCOUNT", entity: "Invoice", entityId: result.invoice?.id ?? sessionId, details: { discount: manualDiscount } },
      });
    }

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof LoyaltyError) return jsonError(error.message, 400);
    if (error instanceof BillChangedError) {
      return jsonError("This table's orders just changed. Please review the bill and settle again.", 409);
    }
    console.error("Settle bill error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Table ke customer ka stamp card — billing modal mein reward apply karne ke liye
// program/rewards GET mein ek baar load hote hain — har table ke liye dobara nahi
async function loyaltyForSession(
  s: LoadedSession,
  program: Awaited<ReturnType<typeof getProgram>>,
  rewards: Awaited<ReturnType<typeof getActiveRewards>>
) {
  if (!s.customerId) return null;
  if (!program.enabled) return null;
  const state = await cardState(s.restaurantId, s.customerId, { program, rewards });
  const split = splitAmounts(s.orders);
  const unpaidSubtotal = round2(split.unpaidSubtotal - split.unpaidOffer);
  const available = await Promise.all(
    state.rewards
      .filter((r) => r.unlocked)
      .map(async (r) => {
        const row = rewards.find((x) => x.id === r.id)!;
        return { id: r.id, title: r.title, stampsRequired: r.stampsRequired, discount: await rewardDiscount(row, unpaidSubtotal) };
      })
  );
  return {
    cardName: state.cardName,
    stampIcon: state.stampIcon,
    stamps: state.stamps,
    size: state.size,
    minBillAmount: state.minBillAmount,
    available,
  };
}
