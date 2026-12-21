import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { BUSINESS } from "@/lib/business";
import { emailLayout, sendEmail } from "@/lib/email";
import { cityPartnerIn, existingLoginProblem, newAgentCode } from "@/lib/sales";
import { cleanCity, isPartnerType, partnerLabel } from "@/lib/sales-types";
import { agentRulesSchema } from "../../schemas";

type Params = { params: Promise<{ id: string }> };

const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("accept"),
      // Sales person ka pakka code — trial kitne din ka, kis plan pe
      planId: z.string().min(1, "Please choose the plan for the trial code"),
      days: z.coerce.number().int().min(1).max(90).default(30),
    })
    .merge(agentRulesSchema),
  z.object({ action: z.literal("reject") }),
  z.object({ action: z.literal("cancel") }),
]);

// Sirf password / PAN / bank — naam, mobile, email, city record ke liye rehte hain
const WIPE = { passwordHash: null, address: null, pan: null, bankName: null, bankAccount: null, bankIfsc: null, upiId: null };

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

// Join link ki request — Accept (account + code banta hai), Reject, ya bheja hua link band (Cancel)
export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const { id } = await params;
    const invite = await db.salesInvite.findUnique({ where: { id } });
    if (!invite) return jsonError("Request not found", 404);

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const body = parsed.data;
    const log = (action: string, details?: Record<string, unknown>) => logAdmin(request, auth.admin.id, action, "SalesInvite", id, details);

    if (body.action === "cancel") {
      const { count } = await db.salesInvite.updateMany({ where: { id, status: "SENT" }, data: { status: "CANCELLED" } });
      if (!count) return jsonError("This link is already used or closed", 400);
      await log("SALES_INVITE_CANCEL", { name: invite.name, phone: invite.phone });
      return NextResponse.json({ success: true, data: { message: "Link closed" } });
    }

    if (invite.status !== "SUBMITTED") return jsonError("This request is already accepted or rejected", 400);

    if (body.action === "reject") {
      const { count } = await db.salesInvite.updateMany({
        where: { id, status: "SUBMITTED" },
        data: { status: "REJECTED", decidedAt: new Date(), decidedBy: auth.admin.email, ...WIPE },
      });
      if (!count) return jsonError("This request is already accepted or rejected", 400);
      await log("SALES_INVITE_REJECT", { name: invite.name, phone: invite.phone, email: invite.email });
      return NextResponse.json({ success: true, data: { message: "Request rejected" } });
    }

    // Accept — yahin account, sales person aur pakka code banta hai
    const email = invite.email;
    if (!email) return jsonError("This request is incomplete. Please reject it and send a new link.", 400);
    // passwordHash nahi = form mein pehle se bane account (business) ka password diya tha — usi account mein sales partner judta hai
    const sameLogin = !invite.passwordHash;
    const account = await db.user.findUnique({ where: { email }, select: { id: true, isActive: true, phone: true } });
    if (sameLogin) {
      const problem = account ? await existingLoginProblem(account) : "The account of this email is not there any more.";
      if (problem) return jsonError(`${problem} Please reject this request and send a new link.`, 400);
    } else if (account) {
      return jsonError("This email now has an AADANT28 account. Please reject this request and send a new link.", 400);
    }
    if (!(await db.plan.findUnique({ where: { id: body.planId }, select: { id: true } }))) return jsonError("Plan not found", 400);
    const type = isPartnerType(invite.type) ? invite.type : "SALES_PARTNER";
    const city = cleanCity(invite.city);
    if (type === "CITY_PARTNER") {
      if (!city) return jsonError("This request has no city. Please reject it and send a new link.", 400);
      const taken = await cityPartnerIn(city);
      if (taken) return jsonError(`${city} already has a City Sales Partner (${taken}). Only one is allowed in a city.`, 400);
    }

    const code = await newAgentCode(invite.name);
    const passwordHash = invite.passwordHash;
    const existingUser = sameLogin ? account : null;
    const agent = await db.$transaction(async (tx) => {
      // Do baar Accept dab jaaye toh doosra yahin ruk jaaye
      const { count } = await tx.salesInvite.updateMany({
        where: { id, status: "SUBMITTED" },
        data: { status: "ACCEPTED", decidedAt: new Date(), decidedBy: auth.admin.email, ...WIPE },
      });
      if (!count) return null;
      // Purana account: naam / password wahi rehta hai (business ka login hai) — sirf khaali mobile bharte hain
      if (existingUser && !existingUser.phone) await tx.user.update({ where: { id: existingUser.id }, data: { phone: invite.phone } });
      const user = existingUser ?? (await tx.user.create({ data: { name: invite.name, email, phone: invite.phone, password: passwordHash! } }));
      const created = await tx.salesAgent.create({
        data: {
          userId: user.id,
          type,
          termsAgreedAt: invite.termsAgreedAt,
          firstPercent: body.firstPercent,
          renewPercent: body.renewPercent ?? Math.round((body.firstPercent / 2) * 100) / 100,
          monthlyMonths: body.monthlyMonths,
          yearlyPayments: body.yearlyPayments,
          city: city || null,
          address: invite.address,
          pan: invite.pan,
          bankName: invite.bankName,
          bankAccount: invite.bankAccount,
          bankIfsc: invite.bankIfsc,
          upiId: invite.upiId,
          // Password usne khud banaya hai — badalna zaroori nahi
          mustChangePassword: false,
          createdBy: auth.admin.email,
        },
      });
      await tx.trialCode.create({
        data: { code, planId: body.planId, days: body.days, salesAgentId: created.id, note: `Sales: ${invite.name}`, createdBy: auth.admin.email },
      });
      await tx.salesInvite.update({ where: { id }, data: { agentId: created.id } });
      return created;
    });
    if (!agent) return jsonError("This request is already accepted or rejected", 400);

    await log("SALES_INVITE_ACCEPT", {
      agentId: agent.id, name: invite.name, email, phone: invite.phone, type, city: city || null, sameLogin, firstPercent: body.firstPercent,
      renewPercent: agent.renewPercent, monthlyMonths: body.monthlyMonths, yearlyPayments: body.yearlyPayments, code, planId: body.planId, days: body.days,
    });

    // Khabar email se bhi (na jaaye toh bhi Accept ho chuka — admin WhatsApp se bhej sakta hai)
    const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
    const loginUrl = `${base}/sales/login`;
    const passwordLine = sameLogin ? `the same as your ${BUSINESS.brand} account` : "the one you chose in the form";
    await sendEmail(
      email,
      `Your ${BUSINESS.brand} sales account is approved`,
      emailLayout(
        "Your sales account is approved",
        `<p>Hi ${escapeHtml(invite.name)},</p>
         <p>Welcome to ${BUSINESS.brand} as a ${partnerLabel(type)}. Your account is ready.</p>
         <p>Log in here: <a href="${loginUrl}">${loginUrl}</a><br>Email: ${escapeHtml(email)}<br>Password: ${passwordLine}</p>
         <p>Your partner code:</p>
         <p style="font-size:26px;font-weight:bold;letter-spacing:3px;margin:12px 0">${code}</p>
         <p>Give this code to a new business. When they register with it, the business is counted as yours.</p>`
      ),
      `Hi ${invite.name},\n\nWelcome to ${BUSINESS.brand} as a ${partnerLabel(type)}. Your account is ready.\n\nLog in: ${loginUrl}\nEmail: ${email}\nPassword: ${passwordLine}\n\nYour partner code: ${code}\nGive this code to a new business. When they register with it, the business is counted as yours.`
    ).catch((err) => console.error("Sales approval email error:", err));

    return NextResponse.json({ success: true, data: { message: `${invite.name} is added`, id: agent.id, name: invite.name, email, phone: invite.phone, code, sameLogin } });
  } catch (error) {
    console.error("Sales join request update failed:", error);
    return jsonError("Could not save", 500);
  }
}
