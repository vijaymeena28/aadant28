import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { PRODUCT_LABEL, newAgentCode, syncCommissions, tempPassword } from "@/lib/sales";
import { agentDetailsSchema, agentRulesSchema, nameSchema, phoneSchema } from "./schemas";

// Sales Team — sabhi sales person ki list (totals ke saath) + naya sales person banao
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    await syncCommissions();

    const [agents, earned, paid, reds, paidClients, plans] = await Promise.all([
      db.salesAgent.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { name: true, email: true, phone: true, isActive: true } },
          trialCodes: { select: { code: true, isActive: true }, orderBy: { createdAt: "asc" } },
        },
      }),
      db.salesCommission.groupBy({ by: ["agentId"], _sum: { amount: true } }),
      db.salesPayout.groupBy({ by: ["agentId"], _sum: { amount: true } }),
      db.trialRedemption.findMany({ where: { code: { salesAgentId: { not: null } } }, select: { code: { select: { salesAgentId: true } } } }),
      db.salesCommission.findMany({
        where: { subscriptionId: { not: null } },
        select: { agentId: true, clientUserId: true, product: true },
        distinct: ["agentId", "clientUserId", "product"],
      }),
      db.plan.findMany({ where: { isActive: true }, orderBy: [{ product: "asc" }, { sortOrder: "asc" }], select: { id: true, displayName: true, product: true } }),
    ]);

    const sum = (list: { agentId: string; _sum: { amount: unknown } }[], id: string) => Number(list.find((x) => x.agentId === id)?._sum.amount ?? 0);
    const data = agents.map((a) => {
      const e = sum(earned, a.id);
      const p = sum(paid, a.id);
      return {
        id: a.id,
        name: a.user.name,
        email: a.user.email,
        phone: a.user.phone,
        city: a.city,
        firstPercent: Number(a.firstPercent),
        renewPercent: Number(a.renewPercent),
        isActive: a.isActive && a.user.isActive,
        codes: a.trialCodes.filter((c) => c.isActive).map((c) => c.code),
        clients: reds.filter((r) => r.code.salesAgentId === a.id).length,
        paidClients: paidClients.filter((c) => c.agentId === a.id).length,
        earned: Math.round(e * 100) / 100,
        paidOut: Math.round(p * 100) / 100,
        balance: Math.round((e - p) * 100) / 100,
        createdAt: a.createdAt,
      };
    });
    return NextResponse.json({
      success: true,
      data: { agents: data, plans: plans.map((p) => ({ id: p.id, label: `${p.displayName} (${PRODUCT_LABEL[p.product]})` })) },
    });
  } catch (error) {
    console.error("Sales team load failed:", error);
    return jsonError("Could not load the sales team", 500);
  }
}

const createSchema = z
  .object({
    name: nameSchema,
    email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
    phone: phoneSchema,
    // Sales person ka pakka code — trial kitne din ka, kis plan pe
    planId: z.string().min(1, "Please choose the plan for the trial code"),
    days: z.coerce.number().int().min(1).max(90).default(30),
  })
  .merge(agentRulesSchema)
  .merge(agentDetailsSchema);

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const d = parsed.data;

    if (await db.user.findUnique({ where: { email: d.email }, select: { id: true } })) {
      return jsonError("This email already has an AADANT28 account. Please use another email.", 400);
    }
    if (!(await db.plan.findUnique({ where: { id: d.planId }, select: { id: true } }))) return jsonError("Plan not found", 400);

    const password = tempPassword();
    const code = await newAgentCode(d.name);
    const agent = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: d.name, email: d.email, phone: d.phone, password: await bcrypt.hash(password, 12) },
      });
      const created = await tx.salesAgent.create({
        data: {
          userId: user.id,
          firstPercent: d.firstPercent,
          renewPercent: d.renewPercent ?? Math.round((d.firstPercent / 2) * 100) / 100,
          monthlyMonths: d.monthlyMonths,
          yearlyPayments: d.yearlyPayments,
          city: d.city || null,
          address: d.address || null,
          pan: d.pan || null,
          bankName: d.bankName || null,
          bankAccount: d.bankAccount || null,
          bankIfsc: d.bankIfsc || null,
          upiId: d.upiId || null,
          note: d.note || null,
          createdBy: auth.admin.email,
        },
      });
      // Pakka code — hamesha chale (koi limit nahi), charon business mein
      await tx.trialCode.create({
        data: { code, planId: d.planId, days: d.days, salesAgentId: created.id, note: `Sales: ${d.name}`, createdBy: auth.admin.email },
      });
      return created;
    });

    // Password, PAN, bank — record mein nahi
    await logAdmin(request, auth.admin.id, "SALES_CREATE", "SalesAgent", agent.id, {
      name: d.name, email: d.email, phone: d.phone, firstPercent: d.firstPercent, renewPercent: agent.renewPercent,
      monthlyMonths: d.monthlyMonths, yearlyPayments: d.yearlyPayments, code, planId: d.planId, days: d.days,
    });
    return NextResponse.json({ success: true, data: { id: agent.id, name: d.name, email: d.email, phone: d.phone, code, password } });
  } catch (error) {
    console.error("Sales person create failed:", error);
    return jsonError("Could not create the sales person", 500);
  }
}
