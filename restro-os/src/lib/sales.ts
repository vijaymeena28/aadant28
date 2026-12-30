import { createHash, randomBytes, randomInt } from "crypto";
import { NextResponse } from "next/server";
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { getTeamSession } from "@/lib/team";
import { getSalesTerms } from "@/lib/sales-terms";
import { cleanCity, isPartnerType, type PartnerType } from "@/lib/sales-types";

// ===========================================================================
// SALES TEAM — sales person ka login, uske naam ka trial code, aur client ki payment pe commission.
// Commission ka niyam (har sales person ki deal alag, admin badal sakta hai):
//   - client ki pehli payment pe firstPercent, baad ki (renewal) pe renewPercent
//   - saal se chhota plan (monthly): client ki pehli payment se monthlyMonths mahine tak hi
//   - saal ya bada plan (yearly): kul yearlyPayments payments tak hi
// Har payment ka % usi waqt likh diya jaata hai (SalesCommission) — baad mein deal badle toh purana hisaab nahi badalta.
// ===========================================================================

export const PRODUCT_LABEL: Record<BusinessType, string> = { RESTAURANT: "Restaurant", HOTEL: "Hotel", BILLIARD: "Billiard", GYM: "Gym" };

const num = (d: unknown) => Number(d ?? 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const YEARLY_DAYS = 360;

// ---------------------------------------------------------------------------
// Login wala sales person (active) — warna null

// Aam login se; nahi toh Team login se (restaurant demo khulne pe aam login demo ka ho jaata hai — sales panel phir bhi chale)
export async function getSalesAgent() {
  const session = await getSession();
  return (session.demo ? null : await agentOf(session)) ?? (await agentOf(await getTeamSession()));
}

async function agentOf(session: { userId?: string; sessionVersion?: number }) {
  if (!session.userId) return null;
  const agent = await db.salesAgent.findUnique({
    where: { userId: session.userId },
    include: { user: { select: { id: true, name: true, email: true, phone: true, isActive: true, sessionVersion: true } } },
  });
  if (!agent || !agent.isActive || !agent.user.isActive || !sessionIsCurrent(session, agent.user)) return null;
  return agent;
}

export async function requireSales() {
  const agent = await getSalesAgent();
  if (!agent) return { error: NextResponse.json({ success: false, error: "Please log in to the sales account" }, { status: 401 }) } as const;
  return { agent } as const;
}

// ---------------------------------------------------------------------------
// Codes aur password

// 0/O, 1/I/L jaise confuse karne wale akshar nahi — phone pe bolna aasaan
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PASS_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
const pick = (chars: string, n: number) => Array.from({ length: n }, () => chars[randomInt(chars.length)]).join("");

// Sales person ke naam se yaad rehne wala code — RAHUL-K7P2
export async function newAgentCode(name: string) {
  const base = (name.trim().split(/\s+/)[0] || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8) || "SALES";
  for (let i = 0; i < 20; i++) {
    const code = `${base}-${pick(CODE_CHARS, 4)}`;
    if (!(await db.trialCode.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  return `${base}-${pick(CODE_CHARS, 8)}`;
}

export const tempPassword = () => pick(PASS_CHARS, 10);

// ---------------------------------------------------------------------------
// Join link — token sirf link mein, database mein uska sha256. Ek baar chalta hai, 24 ghante.

export const INVITE_HOURS = 24;
export const newInviteToken = () => randomBytes(24).toString("base64url");
export const inviteTokenHash = (token: string) => createHash("sha256").update(`sales-invite:${token}`).digest("hex");

// Link abhi bhara ja sakta hai ya nahi — warna sales person ko dikhane wala message
export function inviteProblem(invite: { status: string; expiresAt: Date } | null): string | null {
  if (!invite || invite.status === "CANCELLED") return "This link is not valid. Please ask the AADANT28 team for a new link.";
  if (invite.status === "SUBMITTED") return "You have already sent this form. The AADANT28 team will check it and contact you.";
  if (invite.status === "ACCEPTED") return "Your account is already approved. Please log in on the sales login page.";
  if (invite.status === "REJECTED") return "This request was not approved. Please contact the AADANT28 team.";
  if (invite.expiresAt < new Date()) return "This link has expired. Please ask the AADANT28 team for a new link.";
  return null;
}

// ---------------------------------------------------------------------------
// Ek city mein ek hi chalu City Sales Partner — us city ka chalu partner (naam), warna null

export async function cityPartnerIn(city: string, exceptAgentId?: string) {
  const name = cleanCity(city);
  if (!name) return null;
  const other = await db.salesAgent.findFirst({
    where: {
      type: "CITY_PARTNER",
      isActive: true,
      city: { equals: name, mode: "insensitive" },
      ...(exceptAgentId ? { id: { not: exceptAgentId } } : {}),
    },
    select: { user: { select: { name: true } } },
  });
  return other ? other.user.name : null;
}

// Yahi login kisi business (ya admin) ka bhi hai? Sales team ke banaye account mein signupProduct nahi hota aur
// koi business / plan nahi. Aise "saajha" login pe sales ka Turn off / New password / Delete business ko nahi chhoota.
export async function loginIsShared(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { isSaasAdmin: true, signupProduct: true, teamMember: { select: { id: true } }, _count: { select: { restaurantUsers: true } } },
  });
  if (!user) return false;
  // teamMember = AADANT28 team ka login bhi hai (Admin → Team) — sales band / delete karne se woh na mite
  if (user.isSaasAdmin || user.signupProduct || user.teamMember || user._count.restaurantUsers > 0) return true;
  return !!(await db.subscription.findFirst({ where: { userId }, select: { id: true } }));
}

// Is email ka account pehle se hai — usme sales partner jud sakta hai ya nahi. null = jud sakta hai
export async function existingLoginProblem(user: { id: string; isActive: boolean }): Promise<string | null> {
  if (!user.isActive) return "This email cannot be used. Please use another email.";
  if (await db.salesAgent.findUnique({ where: { userId: user.id }, select: { id: true } })) return "This email is already in the AADANT28 sales team.";
  return null;
}

// Appointment ki tareekh se gine mahine (terms: "Months are counted from your date of appointment")
function addMonthsClamped(d: Date, months: number) {
  const x = new Date(d);
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + months);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return x;
}

// Abhi kaun sa mahina chal raha hai (1 = pehla), kab se kab tak
export function appointmentMonth(joined: Date, now = new Date()) {
  let n = 0;
  while (n < 1200 && addMonthsClamped(joined, n + 1) <= now) n++;
  return { number: n + 1, start: addMonthsClamped(joined, n), end: addMonthsClamped(joined, n + 1) };
}

// ---------------------------------------------------------------------------
// Commission — naye paid payments ka hisaab likho (pehle se likhe nahi chhoote / badalte)

function addMonths(d: Date, months: number) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + months);
  return x;
}

export async function syncCommissions(agentId?: string) {
  const reds = await db.trialRedemption.findMany({
    where: { code: agentId ? { salesAgentId: agentId } : { salesAgentId: { not: null } } },
    select: { userId: true, product: true, createdAt: true, code: { select: { salesAgentId: true } } },
  });
  if (!reds.length) return 0;

  const agentIds = [...new Set(reds.map((r) => r.code.salesAgentId!))];
  const [agents, subs, done] = await Promise.all([
    db.salesAgent.findMany({ where: { id: { in: agentIds } } }),
    // Client ki asli (Razorpay) payments — trial / admin ka free plan nahi
    db.subscription.findMany({
      where: { userId: { in: [...new Set(reds.map((r) => r.userId))] }, source: "PAYMENT", status: "ACTIVE", amount: { gt: 0 } },
      select: { id: true, userId: true, product: true, amount: true, createdAt: true, plan: { select: { duration: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.salesCommission.findMany({ where: { agentId: { in: agentIds }, subscriptionId: { not: null } }, select: { subscriptionId: true } }),
  ]);
  const agentById = new Map(agents.map((a) => [a.id, a]));
  const recorded = new Set(done.map((d) => d.subscriptionId));

  const rows: {
    agentId: string;
    subscriptionId: string;
    clientUserId: string;
    product: BusinessType;
    kind: string;
    baseAmount: number;
    percent: number;
    amount: number;
    note: string | null;
    paidAt: Date;
  }[] = [];

  for (const r of reds) {
    const agent = agentById.get(r.code.salesAgentId!);
    if (!agent) continue;
    // Code lagne ke baad ki payments hi (usi business ki)
    const chain = subs.filter((s) => s.userId === r.userId && s.product === r.product && s.createdAt >= r.createdAt);
    if (!chain.length) continue;
    const until = addMonths(chain[0].createdAt, agent.monthlyMonths);
    let yearly = 0;
    chain.forEach((s, i) => {
      const isYearly = s.plan.duration >= YEARLY_DAYS;
      let percent = i === 0 ? num(agent.firstPercent) : num(agent.renewPercent);
      let note: string | null = null;
      if (isYearly) {
        yearly++;
        if (yearly > agent.yearlyPayments) {
          percent = 0;
          note = `Yearly plan — commission only on ${agent.yearlyPayments} payment${agent.yearlyPayments === 1 ? "" : "s"}`;
        }
      } else if (s.createdAt > until) {
        percent = 0;
        note = `Monthly plan — commission only for ${agent.monthlyMonths} months`;
      }
      if (recorded.has(s.id)) return;
      const base = num(s.amount);
      rows.push({
        agentId: agent.id,
        subscriptionId: s.id,
        clientUserId: r.userId,
        product: r.product,
        kind: i === 0 ? "FIRST" : "RENEWAL",
        baseAmount: base,
        percent,
        amount: round2((base * percent) / 100),
        note,
        paidAt: s.createdAt,
      });
    });
  }
  if (!rows.length) return 0;
  const { count } = await db.salesCommission.createMany({ data: rows, skipDuplicates: true });
  return count;
}

// ---------------------------------------------------------------------------
// Ek sales person ki poori report — sales page aur admin page dono

function istMonthStart(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600_000);
}

export type ClientStatus = "PAID" | "TRIAL" | "FREE" | "EXPIRED" | "NO_PLAN";

export async function agentReport(agentId: string) {
  await syncCommissions(agentId);
  const agent = await db.salesAgent.findUnique({
    where: { id: agentId },
    include: {
      user: { select: { name: true, email: true, phone: true, isActive: true } },
      trialCodes: {
        orderBy: { createdAt: "asc" },
        select: { id: true, code: true, days: true, maxUses: true, usedCount: true, expiresAt: true, isActive: true, note: true, createdAt: true, plan: { select: { displayName: true, product: true } } },
      },
      commissions: { orderBy: { paidAt: "desc" } },
      payouts: { orderBy: { paidOn: "desc" } },
    },
  });
  if (!agent) return null;

  const reds = await db.trialRedemption.findMany({
    where: { code: { salesAgentId: agentId } },
    select: { userId: true, product: true, createdAt: true, code: { select: { code: true } } },
    orderBy: { createdAt: "desc" },
  });
  const userIds = [...new Set(reds.map((r) => r.userId))];
  const [users, owners, subs] = userIds.length
    ? await Promise.all([
        db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true, phone: true } }),
        db.restaurantUser.findMany({
          where: { userId: { in: userIds }, role: "OWNER" },
          select: { userId: true, restaurant: { select: { name: true, city: true, businessType: true } } },
        }),
        db.subscription.findMany({
          where: { userId: { in: userIds }, status: "ACTIVE" },
          select: { userId: true, product: true, source: true, endDate: true },
          orderBy: { endDate: "desc" },
        }),
      ])
    : [[], [], []];
  const userById = new Map(users.map((u) => [u.id, u]));
  const now = new Date();

  const clients = reds.map((r) => {
    const u = userById.get(r.userId);
    const biz = owners.find((o) => o.userId === r.userId && o.restaurant.businessType === r.product)?.restaurant;
    const mySubs = subs.filter((s) => s.userId === r.userId && s.product === r.product);
    const live = mySubs.find((s) => s.endDate && s.endDate >= now);
    const status: ClientStatus = live
      ? live.source === "PAYMENT"
        ? "PAID"
        : live.source === "ADMIN_GRANT"
          ? "FREE"
          : "TRIAL"
      : mySubs.length
        ? "EXPIRED"
        : "NO_PLAN";
    const rows = agent.commissions.filter((c) => c.clientUserId === r.userId && c.product === r.product && c.subscriptionId);
    return {
      userId: r.userId,
      product: r.product,
      productLabel: PRODUCT_LABEL[r.product],
      ownerName: u?.name ?? "—",
      phone: u?.phone ?? null,
      email: u?.email ?? null,
      businessName: biz?.name ?? null,
      city: biz?.city ?? null,
      code: r.code.code,
      registeredAt: r.createdAt,
      status,
      until: live?.endDate ?? mySubs[0]?.endDate ?? null,
      payments: rows.length,
      paidTotal: round2(rows.reduce((n, c) => n + num(c.baseAmount), 0)),
      commission: round2(rows.reduce((n, c) => n + num(c.amount), 0)),
    };
  });

  const clientName = (userId: string | null, product: BusinessType | null) => {
    const c = clients.find((x) => x.userId === userId && x.product === product);
    return c ? c.businessName || c.ownerName : null;
  };
  const earned = round2(agent.commissions.reduce((n, c) => n + num(c.amount), 0));
  const paidOut = round2(agent.payouts.reduce((n, p) => n + num(p.amount), 0));
  const monthStart = istMonthStart(now);

  // Terms (admin ki likhi) + is mahine ka target — sale = client ki pehli payment
  const type: PartnerType = isPartnerType(agent.type) ? agent.type : "SALES_PARTNER";
  const terms = (await getSalesTerms())[type];
  const month = appointmentMonth(agent.createdAt, now);
  const period = {
    number: month.number,
    start: month.start,
    // Aakhri din (agla mahina shuru hone se ek din pehle)
    end: new Date(month.end.getTime() - 86400000),
    sales: agent.commissions.filter((c) => c.kind === "FIRST" && c.paidAt >= month.start && c.paidAt < month.end).length,
    target: month.number === 1 ? terms.firstTarget : terms.monthlyTarget,
  };

  return {
    agent: {
      id: agent.id,
      name: agent.user.name,
      email: agent.user.email,
      phone: agent.user.phone,
      type,
      termsAgreedAt: agent.termsAgreedAt,
      firstPercent: num(agent.firstPercent),
      renewPercent: num(agent.renewPercent),
      monthlyMonths: agent.monthlyMonths,
      yearlyPayments: agent.yearlyPayments,
      city: agent.city,
      address: agent.address,
      pan: agent.pan,
      bankName: agent.bankName,
      bankAccount: agent.bankAccount,
      bankIfsc: agent.bankIfsc,
      upiId: agent.upiId,
      note: agent.note,
      mustChangePassword: agent.mustChangePassword,
      // Yahi login business ka bhi hai — admin page pe New password / email badalna band
      sharedLogin: await loginIsShared(agent.userId),
      isActive: agent.isActive && agent.user.isActive,
      createdAt: agent.createdAt,
    },
    totals: {
      clients: clients.length,
      clientsThisMonth: clients.filter((c) => c.registeredAt >= monthStart).length,
      paidClients: clients.filter((c) => c.payments > 0).length,
      earned,
      earnedThisMonth: round2(agent.commissions.filter((c) => c.paidAt >= monthStart).reduce((n, c) => n + num(c.amount), 0)),
      paidOut,
      balance: round2(earned - paidOut),
    },
    terms,
    period,
    codes: agent.trialCodes.map((c) => ({
      id: c.id,
      code: c.code,
      days: c.days,
      maxUses: c.maxUses,
      usedCount: c.usedCount,
      expiresAt: c.expiresAt,
      isActive: agent.isActive && c.isActive && (!c.expiresAt || c.expiresAt > now) && (c.maxUses == null || c.usedCount < c.maxUses),
      enabled: c.isActive,
      plan: `${c.plan.displayName} (${PRODUCT_LABEL[c.plan.product]})`,
      note: c.note,
      createdAt: c.createdAt,
    })),
    clients,
    commissions: agent.commissions.map((c) => ({
      id: c.id,
      kind: c.kind,
      client: c.subscriptionId ? clientName(c.clientUserId, c.product) : null,
      product: c.product ? PRODUCT_LABEL[c.product] : null,
      baseAmount: num(c.baseAmount),
      percent: num(c.percent),
      amount: num(c.amount),
      note: c.note,
      paidAt: c.paidAt,
      manual: !c.subscriptionId,
    })),
    payouts: agent.payouts.map((p) => ({ id: p.id, amount: num(p.amount), paidOn: p.paidOn, method: p.method, reference: p.reference, note: p.note })),
  };
}

export type AgentReport = NonNullable<Awaited<ReturnType<typeof agentReport>>>;
