import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { forgetMembership, jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { PRODUCT_LABEL, agentReport, cityPartnerIn, loginIsShared, newAgentCode, syncCommissions, tempPassword } from "@/lib/sales";
import { cleanCity } from "@/lib/sales-types";
import { agentDetailsSchema, agentRulesSchema, nameSchema, phoneSchema } from "../schemas";

type Params = { params: Promise<{ id: string }> };

// Ek sales person — poori report (clients, commission, payments, codes) + plans (naya code banane ke liye)
export async function GET(_request: Request, { params }: Params) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const report = await agentReport((await params).id);
    if (!report) return jsonError("Sales person not found", 404);
    const plans = await db.plan.findMany({
      where: { isActive: true },
      orderBy: [{ product: "asc" }, { sortOrder: "asc" }],
      select: { id: true, displayName: true, product: true },
    });
    return NextResponse.json({ success: true, data: { ...report, plans: plans.map((p) => ({ id: p.id, label: `${p.displayName} (${PRODUCT_LABEL[p.product]})` })) } });
  } catch (error) {
    console.error("Sales person load failed:", error);
    return jsonError("Could not load the sales person", 500);
  }
}

// "2026-12-09" → us din dopahar (IST) — timezone se tareekh na khiske
const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a date")
  .transform((v) => new Date(`${v}T12:00:00+05:30`));

const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("update"),
      name: nameSchema,
      email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
      phone: phoneSchema,
    })
    .merge(agentRulesSchema)
    .merge(agentDetailsSchema),
  z.object({ action: z.literal("setActive"), isActive: z.boolean() }),
  z.object({ action: z.literal("resetPassword") }),
  z.object({ action: z.literal("delete") }),
  z.object({
    action: z.literal("createCode"),
    planId: z.string().min(1, "Please choose a plan"),
    days: z.coerce.number().int().min(1).max(90),
    maxUses: z.coerce.number().int().min(1).max(100000).optional(),
    validForDays: z.coerce.number().int().min(1).max(365).optional(),
    note: z.string().trim().max(200).optional(),
  }),
  z.object({ action: z.literal("setCodeActive"), codeId: z.string().min(1), isActive: z.boolean() }),
  z.object({
    action: z.literal("addPayout"),
    amount: z.coerce.number().positive("Please enter the amount").max(10_000_000),
    paidOn: dateOnly,
    method: z.enum(["UPI", "BANK", "CASH"]),
    reference: z.string().trim().max(100).optional(),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({ action: z.literal("deletePayout"), payoutId: z.string().min(1) }),
  z.object({
    action: z.literal("addAdjustment"),
    amount: z.coerce
      .number()
      .min(-10_000_000)
      .max(10_000_000)
      .refine((v) => v !== 0, "Please enter the amount"),
    date: dateOnly,
    note: z.string().trim().min(2, "Please write the reason").max(300),
  }),
  z.object({ action: z.literal("deleteAdjustment"), commissionId: z.string().min(1) }),
]);

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    const agent = await db.salesAgent.findUnique({ where: { id }, include: { user: { select: { id: true, email: true, name: true } } } });
    if (!agent) return jsonError("Sales person not found", 404);

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const body = parsed.data;
    const ok = (message: string, extra: Record<string, unknown> = {}) => NextResponse.json({ success: true, data: { message, ...extra } });
    // Admin ne kya kiya — password / PAN / bank ki value kabhi record mein nahi
    const log = (action: string, details?: Record<string, unknown>) => logAdmin(request, auth.admin.id, action, "SalesAgent", id, details);

    switch (body.action) {
      case "update": {
        if (body.email !== agent.user.email) {
          // Yahi email business ka login bhi hai — yahan se badle toh business ka login bhi badal jaata
          if (await loginIsShared(agent.userId)) return jsonError("This email is also the login of a business. It cannot be changed here.", 400);
          if (await db.user.findUnique({ where: { email: body.email }, select: { id: true } })) {
            return jsonError("This email already has an AADANT28 account. Please use another email.", 400);
          }
        }
        const city = cleanCity(body.city);
        if (body.type === "CITY_PARTNER") {
          if (!city) return jsonError("Please enter the city of the City Sales Partner", 400);
          const taken = agent.isActive ? await cityPartnerIn(city, id) : null;
          if (taken) return jsonError(`${city} already has a City Sales Partner (${taken}). Only one is allowed in a city.`, 400);
        }
        // Ab tak ki payments ka commission purani deal se likh do — naya % sirf aage ki payments pe
        await syncCommissions(id);
        await db.$transaction([
          db.user.update({ where: { id: agent.userId }, data: { name: body.name, email: body.email, phone: body.phone } }),
          db.salesAgent.update({
            where: { id },
            data: {
              type: body.type,
              firstPercent: body.firstPercent,
              renewPercent: body.renewPercent ?? Math.round((body.firstPercent / 2) * 100) / 100,
              monthlyMonths: body.monthlyMonths,
              yearlyPayments: body.yearlyPayments,
              city: city || null,
              address: body.address || null,
              pan: body.pan || null,
              bankName: body.bankName || null,
              bankAccount: body.bankAccount || null,
              bankIfsc: body.bankIfsc || null,
              upiId: body.upiId || null,
              note: body.note || null,
            },
          }),
        ]);
        await log("SALES_EDIT", {
          name: body.name, email: body.email, phone: body.phone, firstPercent: body.firstPercent, renewPercent: body.renewPercent ?? null,
          monthlyMonths: body.monthlyMonths, yearlyPayments: body.yearlyPayments, type: body.type, city: city || null,
          bankOrPanChanged: (body.pan || null) !== agent.pan || (body.bankAccount || null) !== agent.bankAccount || (body.bankIfsc || null) !== agent.bankIfsc || (body.upiId || null) !== agent.upiId,
        });
        return ok("Saved");
      }

      case "setActive": {
        // Dobara chalu — us city mein is beech koi aur City Sales Partner na ban gaya ho
        if (body.isActive && agent.type === "CITY_PARTNER" && agent.city) {
          const taken = await cityPartnerIn(agent.city, id);
          if (taken) return jsonError(`${agent.city} now has another City Sales Partner (${taken}). Turn that one off first, or change the type here.`, 400);
        }
        // Band = sales panel band; uske code bhi nahi chalte (trial.ts sales person dekhta hai) — purana hisaab rehta hai.
        // Sirf sales ka login ho toh login bhi band. Yahi login business ka bhi ho toh business chalta rehta hai.
        const shared = await loginIsShared(agent.userId);
        await db.$transaction([
          db.salesAgent.update({ where: { id }, data: { isActive: body.isActive } }),
          ...(shared
            ? []
            : [
                db.user.update({
                  where: { id: agent.userId },
                  data: body.isActive ? { isActive: true } : { isActive: false, sessionVersion: { increment: 1 } },
                }),
              ]),
        ]);
        forgetMembership(agent.userId);
        await log(body.isActive ? "SALES_ON" : "SALES_OFF", { sharedLogin: shared });
        if (body.isActive) return ok("Account turned on");
        return ok(shared ? "Sales account turned off. The sales panel and codes stopped; the business login still works." : "Account turned off — login and codes stopped");
      }

      case "delete": {
        // Paise ka record (commission / payment) ho toh delete nahi — hisaab aur TDS ke liye rehna chahiye; Turn off karo
        await syncCommissions(id);
        const [commissions, payouts] = await Promise.all([db.salesCommission.count({ where: { agentId: id } }), db.salesPayout.count({ where: { agentId: id } })]);
        if (commissions || payouts) {
          return jsonError(`${agent.user.name} has commission or payment records, so this account cannot be deleted. Please turn it off instead.`, 400);
        }
        const shared = await loginIsShared(agent.userId);
        const codes = await db.trialCode.findMany({ where: { salesAgentId: id }, select: { id: true, _count: { select: { redemptions: true } } } });
        const usedCodes = codes.filter((c) => c._count.redemptions > 0).map((c) => c.id);
        const unusedCodes = codes.filter((c) => c._count.redemptions === 0).map((c) => c.id);
        await db.$transaction(async (tx) => {
          // Jis code se koi business register hua — code band + kisi ke naam nahi (business normal grahak). Bina use ka code hat jaata hai.
          await tx.trialCode.updateMany({ where: { id: { in: usedCodes } }, data: { salesAgentId: null, isActive: false } });
          await tx.trialCode.deleteMany({ where: { id: { in: unusedCodes } } });
          await tx.salesInvite.deleteMany({ where: { agentId: id } });
          await tx.salesAgent.delete({ where: { id } });
          // Sirf sales ka login — poora hata do. Business ka bhi login ho toh usse kuch nahi hota.
          if (!shared) {
            await tx.passwordResetToken.deleteMany({ where: { userId: agent.userId } });
            await tx.pushSubscription.deleteMany({ where: { userId: agent.userId } });
            await tx.user.delete({ where: { id: agent.userId } });
          }
        });
        forgetMembership(agent.userId);
        await log("SALES_DELETE", { name: agent.user.name, type: agent.type, city: agent.city, loginDeleted: !shared, codesTurnedOff: usedCodes.length, codesDeleted: unusedCodes.length });
        return ok(shared ? `${agent.user.name} is removed from the sales team. Their business login still works.` : `${agent.user.name}'s sales account is deleted`, { deleted: true });
      }

      case "resetPassword": {
        // Yahi password business ka bhi hai — yahan se naya bane toh business ka login bhi badal jaata
        if (await loginIsShared(agent.userId)) {
          return jsonError("This login is also used for a business. They can make a new password with \"Forgot password\" on the login page.", 400);
        }
        const password = tempPassword();
        await db.$transaction([
          db.user.update({ where: { id: agent.userId }, data: { password: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } } }),
          db.salesAgent.update({ where: { id }, data: { mustChangePassword: true } }),
        ]);
        forgetMembership(agent.userId);
        await log("SALES_PASSWORD_RESET");
        return ok("New password made", { password });
      }

      case "createCode": {
        if (!(await db.plan.findUnique({ where: { id: body.planId }, select: { id: true } }))) return jsonError("Plan not found", 400);
        const code = await newAgentCode(agent.user.name);
        await db.trialCode.create({
          data: {
            code,
            planId: body.planId,
            days: body.days,
            maxUses: body.maxUses ?? null,
            expiresAt: body.validForDays ? new Date(Date.now() + body.validForDays * 86400000) : null,
            note: body.note || `Sales: ${agent.user.name}`,
            salesAgentId: id,
            createdBy: auth.admin.email,
          },
        });
        await log("SALES_CODE_CREATE", { code, planId: body.planId, days: body.days, maxUses: body.maxUses ?? null });
        return ok(`Code ${code} made`, { code });
      }

      case "setCodeActive": {
        const { count } = await db.trialCode.updateMany({ where: { id: body.codeId, salesAgentId: id }, data: { isActive: body.isActive } });
        if (!count) return jsonError("Code not found", 404);
        await log(body.isActive ? "SALES_CODE_ON" : "SALES_CODE_OFF", { codeId: body.codeId });
        return ok(body.isActive ? "Code turned on" : "Code turned off");
      }

      case "addPayout": {
        await db.salesPayout.create({
          data: {
            agentId: id,
            amount: body.amount,
            paidOn: body.paidOn,
            method: body.method,
            reference: body.reference || null,
            note: body.note || null,
            createdBy: auth.admin.email,
          },
        });
        await log("SALES_PAYOUT_ADD", { amount: body.amount, paidOn: body.paidOn, method: body.method, reference: body.reference || null });
        return ok("Payment saved");
      }

      case "deletePayout": {
        const { count } = await db.salesPayout.deleteMany({ where: { id: body.payoutId, agentId: id } });
        if (!count) return jsonError("Payment not found", 404);
        await log("SALES_PAYOUT_DELETE", { payoutId: body.payoutId });
        return ok("Payment removed");
      }

      case "addAdjustment": {
        await db.salesCommission.create({
          data: { agentId: id, kind: "ADJUSTMENT", amount: body.amount, note: body.note, paidAt: body.date, createdBy: auth.admin.email },
        });
        await log("SALES_ADJUSTMENT_ADD", { amount: body.amount, note: body.note, date: body.date });
        return ok(body.amount > 0 ? "Bonus added" : "Deduction added");
      }

      case "deleteAdjustment": {
        // Sirf haath se jodi entry — client payment wala commission nahi hatta
        const { count } = await db.salesCommission.deleteMany({ where: { id: body.commissionId, agentId: id, subscriptionId: null } });
        if (!count) return jsonError("Entry not found", 404);
        await log("SALES_ADJUSTMENT_DELETE", { commissionId: body.commissionId });
        return ok("Entry removed");
      }
    }
    return jsonError("Unknown action", 400);
  } catch (error) {
    console.error("Sales person update failed:", error);
    return jsonError("Could not save", 500);
  }
}
