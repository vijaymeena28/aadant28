import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { GYM_TX } from "@/lib/gym-tx";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { createMembership, dayDate, GymError, nextReceiptNo, renewStart, syncMembershipPaid, todayDate, addDays } from "@/lib/gym";

// Paisa — list (tareekh se), naya payment (dues / product / other), QR wale UPI ko pakka / mana

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const today = todayDate();
    const start = from ? dayDate(from) : today;
    const end = addDays(to ? dayDate(to) : today, 1);
    // IST din → UTC samay (5:30 pehle)
    const shift = (d: Date) => new Date(d.getTime() - 5.5 * 3600000);

    const [payments, pending] = await Promise.all([
      db.gymPayment.findMany({
        where: { outletId: ctx.outletId, status: "PAID", createdAt: { gte: shift(start), lt: shift(end) } },
        orderBy: { createdAt: "desc" },
        take: 500,
        include: { member: { select: { id: true, name: true, memberNo: true, phone: true, portalToken: true } } },
      }),
      db.gymPayment.findMany({
        where: { outletId: ctx.outletId, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        include: { member: { select: { id: true, name: true, memberNo: true, phone: true, portalToken: true } } },
      }),
    ]);
    const productIds = [...new Set([...payments, ...pending].map((p) => p.productId).filter(Boolean))] as string[];
    const products = productIds.length
      ? await db.gymProduct.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } })
      : [];
    const byMethod: Record<string, number> = {};
    for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + Number(p.amount);
    return NextResponse.json({
      success: true,
      data: {
        payments,
        pending,
        products: Object.fromEntries(products.map((p) => [p.id, p.name])),
        total: payments.reduce((s, p) => s + Number(p.amount), 0),
        byMethod,
      },
    });
  } catch (error) {
    console.error("Gym payments GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const postSchema = z.object({
  memberId: z.string().nullable().optional(),
  membershipId: z.string().nullable().optional(),
  amount: z.number().positive().max(10_000_000).optional(),
  method: z.enum(["CASH", "UPI", "CARD", "BANK"]).default("CASH"),
  kind: z.enum(["MEMBERSHIP", "PRODUCT", "OTHER"]).default("MEMBERSHIP"),
  productId: z.string().optional(),
  qty: z.number().int().min(1).max(1000).optional(),
  note: z.string().max(200).nullable().optional(),
  utr: z.string().trim().max(40).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = postSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please check the amount", 400);
    const b = parsed.data;

    const payment = await db.$transaction(async (tx) => {
      if (b.memberId) {
        const m = await tx.gymMember.findFirst({ where: { id: b.memberId, outletId: ctx.outletId }, select: { id: true } });
        if (!m) throw new GymError("Member not found");
      }
      let amount = b.amount ?? 0;
      if (b.kind === "PRODUCT") {
        const product = await tx.gymProduct.findFirst({ where: { id: b.productId, outletId: ctx.outletId } });
        if (!product) throw new GymError("Product not found");
        const qty = b.qty ?? 1;
        amount = b.amount ?? Number(product.price) * qty;
        await tx.gymProduct.update({ where: { id: product.id }, data: { stock: { decrement: qty } } });
      }
      if (b.membershipId) {
        const ms = await tx.gymMembership.findFirst({ where: { id: b.membershipId, outletId: ctx.outletId }, select: { id: true, memberId: true } });
        if (!ms) throw new GymError("Plan not found");
        b.memberId = ms.memberId;
      }
      if (!(amount > 0)) throw new GymError("Enter the amount");
      const p = await tx.gymPayment.create({
        data: {
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          memberId: b.memberId || null,
          membershipId: b.membershipId || null,
          amount,
          method: b.method,
          kind: b.kind,
          productId: b.kind === "PRODUCT" ? b.productId : null,
          qty: b.kind === "PRODUCT" ? b.qty ?? 1 : null,
          utr: b.utr || null,
          note: b.note || null,
          receiptNo: await nextReceiptNo(tx, ctx.outletId),
          createdById: ctx.userId,
        },
      });
      if (b.membershipId) await syncMembershipPaid(tx, b.membershipId);
      return p;
    }, GYM_TX);
    return NextResponse.json({ success: true, data: { id: payment.id, receiptNo: payment.receiptNo } });
  } catch (error) {
    if (error instanceof GymError) return jsonError(error.message, 400);
    console.error("Gym payments POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({
  id: z.string(),
  action: z.enum(["confirm", "reject", "delete"]),
  // Pakka karte waqt kis plan mein jode (member ne QR se renew chuna ho toh woh pehle se)
  membershipId: z.string().nullable().optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { id, action } = parsed.data;

    const p = await db.gymPayment.findFirst({ where: { id, outletId: ctx.outletId } });
    if (!p) return jsonError("Payment not found", 404);

    if (action === "delete") {
      // Galat entry hatana — sirf owner (paisa ka record)
      if (ctx.role !== "OWNER") return jsonError("Only the owner can delete a payment", 403);
      await db.$transaction(async (tx) => {
        await tx.gymPayment.delete({ where: { id } });
        if (p.membershipId) await syncMembershipPaid(tx, p.membershipId);
        if (p.kind === "PRODUCT" && p.productId && p.qty) {
          await tx.gymProduct.updateMany({ where: { id: p.productId }, data: { stock: { increment: p.qty } } });
        }
      }, GYM_TX);
      return NextResponse.json({ success: true });
    }

    if (p.status !== "PENDING") return jsonError("This payment is already handled", 400);
    // QR se aaya UPI — sirf owner/manager pakka kare (paisa account mein dekh ke)
    if (!canAccess(ctx.role, "settings", ctx.access)) return jsonError("Only owner / manager can confirm UPI payments", 403);

    if (action === "reject") {
      await db.gymPayment.update({ where: { id }, data: { status: "REJECTED", confirmedAt: new Date() } });
      return NextResponse.json({ success: true });
    }

    // Chuna hua plan isi gym (branch) aur isi member ka ho — warna doosre gym ke plan ka id daal ke use "paid" dikha dete
    if (parsed.data.membershipId) {
      const ok = await db.gymMembership.findFirst({
        where: { id: parsed.data.membershipId, outletId: ctx.outletId, ...(p.memberId ? { memberId: p.memberId } : {}) },
        select: { id: true },
      });
      if (!ok) return jsonError("Plan not found for this member", 400);
    }

    await db.$transaction(async (tx) => {
      let membershipId = parsed.data.membershipId ?? p.membershipId;
      // Member ne QR se plan chun ke pay kiya — ab plan banao
      const renew = p.note?.match(/^RENEW:(\S+)/);
      if (!membershipId && renew && p.memberId) {
        const start = await renewStart(p.memberId);
        // Renew pe admission fee nahi
        const made = await createMembership(tx, ctx, p.memberId, { planId: renew[1], admissionFee: 0 }, start);
        membershipId = made.membership.id;
      }
      // Koi plan nahi bataya — sabse purana baaki wala plan
      if (!membershipId && p.memberId) {
        const due = await tx.gymMembership.findMany({ where: { memberId: p.memberId, status: "ACTIVE" }, orderBy: { startDate: "asc" } });
        membershipId = due.find((m) => Number(m.paid) < Number(m.total))?.id ?? null;
      }
      await tx.gymPayment.update({
        where: { id },
        data: { status: "PAID", confirmedAt: new Date(), membershipId, receiptNo: await nextReceiptNo(tx, ctx.outletId) },
      });
      if (membershipId) await syncMembershipPaid(tx, membershipId);
    }, GYM_TX);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof GymError) return jsonError(error.message, 400);
    console.error("Gym payments PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
