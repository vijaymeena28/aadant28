import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { PRODUCT_LABEL, cityPartnerIn, existingLoginProblem, newAgentCode, syncCommissions, tempPassword } from "@/lib/sales";
import { getSalesTerms } from "@/lib/sales-terms";
import { cleanCity } from "@/lib/sales-types";
import { agentDetailsSchema, agentRulesSchema, nameSchema, phoneSchema } from "./schemas";

// Sales Team — sabhi sales person ki list (totals ke saath) + naya sales person banao
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    await syncCommissions();

    const [agents, earned, paid, reds, paidClients, plans, invites, terms] = await Promise.all([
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
      // Join link: bhare hue form (Accept / Reject baaki) + bheje hue link jo abhi chal rahe hain
      db.salesInvite.findMany({
        where: { OR: [{ status: "SUBMITTED" }, { status: "SENT", expiresAt: { gt: new Date() } }] },
        orderBy: { createdAt: "desc" },
      }),
      getSalesTerms(),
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
        type: a.type,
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
      data: {
        agents: data,
        plans: plans.map((p) => ({ id: p.id, label: `${p.displayName} (${PRODUCT_LABEL[p.product]})` })),
        // Password ka hash aur link ka token kabhi bahar nahi
        requests: invites
          .filter((i) => i.status === "SUBMITTED")
          .map((i) => ({
            id: i.id, type: i.type, name: i.name, phone: i.phone, email: i.email, city: i.city, address: i.address, pan: i.pan,
            bankName: i.bankName, bankAccount: i.bankAccount, bankIfsc: i.bankIfsc, upiId: i.upiId, submittedAt: i.submittedAt, termsAgreedAt: i.termsAgreedAt,
            // Is email ka AADANT28 account (business) pehle se hai — usi login mein judega
            sameLogin: !i.passwordHash,
          })),
        links: invites.filter((i) => i.status === "SENT").map((i) => ({ id: i.id, type: i.type, name: i.name, phone: i.phone, expiresAt: i.expiresAt, createdAt: i.createdAt })),
        // Accept ke form mein pehle se bhara % (terms ka pehle mahine wala)
        defaultPercent: { CITY_PARTNER: terms.CITY_PARTNER.firstPercent, SALES_PARTNER: terms.SALES_PARTNER.firstPercent },
      },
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

    // Is email ka account (business) pehle se hai — usi mein sales partner judta hai: naam / password wahi, naya password nahi banta
    const account = await db.user.findUnique({ where: { email: d.email }, select: { id: true, isActive: true, phone: true } });
    if (account) {
      const problem = await existingLoginProblem(account);
      if (problem) return jsonError(problem, 400);
    }
    if (!(await db.plan.findUnique({ where: { id: d.planId }, select: { id: true } }))) return jsonError("Plan not found", 400);
    const city = cleanCity(d.city);
    if (d.type === "CITY_PARTNER") {
      if (!city) return jsonError("Please enter the city of the City Sales Partner", 400);
      const taken = await cityPartnerIn(city);
      if (taken) return jsonError(`${city} already has a City Sales Partner (${taken}). Only one is allowed in a city.`, 400);
    }

    const password = account ? undefined : tempPassword();
    const code = await newAgentCode(d.name);
    const agent = await db.$transaction(async (tx) => {
      if (account && !account.phone) await tx.user.update({ where: { id: account.id }, data: { phone: d.phone } });
      const user = account ?? (await tx.user.create({ data: { name: d.name, email: d.email, phone: d.phone, password: await bcrypt.hash(password!, 12) } }));
      const created = await tx.salesAgent.create({
        data: {
          userId: user.id,
          type: d.type,
          firstPercent: d.firstPercent,
          renewPercent: d.renewPercent ?? Math.round((d.firstPercent / 2) * 100) / 100,
          monthlyMonths: d.monthlyMonths,
          yearlyPayments: d.yearlyPayments,
          city: city || null,
          address: d.address || null,
          pan: d.pan || null,
          bankName: d.bankName || null,
          bankAccount: d.bankAccount || null,
          bankIfsc: d.bankIfsc || null,
          upiId: d.upiId || null,
          note: d.note || null,
          // Purana account apna hi password chalata hai
          mustChangePassword: !account,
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
      name: d.name, email: d.email, phone: d.phone, type: d.type, city: city || null, firstPercent: d.firstPercent, renewPercent: agent.renewPercent,
      monthlyMonths: d.monthlyMonths, yearlyPayments: d.yearlyPayments, code, planId: d.planId, days: d.days, sameLogin: !!account,
    });
    return NextResponse.json({ success: true, data: { id: agent.id, name: d.name, email: d.email, phone: d.phone, code, password, sameLogin: !!account } });
  } catch (error) {
    console.error("Sales person create failed:", error);
    return jsonError("Could not create the sales person", 500);
  }
}
