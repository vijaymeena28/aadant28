import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { forgetMembership, jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { tempPassword } from "@/lib/sales";
import { teamLoginIsShared } from "@/lib/team";
import { DEMO_APPS, TEAM_ROLES } from "@/lib/team-roles";
import { DEMO_EMAILS } from "@/lib/demo";

// Team — AADANT28 ke saath kaam karne wale (developer, editor...) jinhe Team Login milta hai + 4 demo account ka haal
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const [members, demos, salesPartners, admins] = await Promise.all([
      db.teamMember.findMany({
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, email: true, isActive: true, isSaasAdmin: true, signupProduct: true, salesAgent: { select: { id: true } }, _count: { select: { restaurantUsers: true } } } } },
      }),
      db.demoBusiness.findMany(),
      db.salesAgent.count({ where: { isActive: true, user: { isActive: true } } }),
      db.user.count({ where: { isSaasAdmin: true, isActive: true } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        members: members.map((m) => ({
          id: m.id,
          name: m.user.name,
          email: m.user.email,
          role: m.role,
          isActive: m.isActive && m.user.isActive,
          // Abhi tak admin ka diya password hi hai
          mustChangePassword: m.mustChangePassword,
          // Yahi login business / sales / admin ka bhi hai — yahan se password ya login nahi badalta
          shared: !!(m.user.isSaasAdmin || m.user.signupProduct || m.user.salesAgent || m.user._count.restaurantUsers),
          createdAt: m.createdAt,
        })),
        demos: DEMO_APPS.map((a) => ({ product: a.product, label: a.label, refreshedAt: demos.find((d) => d.product === a.product)?.refreshedAt ?? null })),
        // Inhe Team Login apne aap milta hai — yahan jodne ki zaroorat nahi
        salesPartners,
        admins,
      },
    });
  } catch (error) {
    console.error("Team load failed:", error);
    return jsonError("Could not load the team", 500);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Please enter the name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  role: z.enum(TEAM_ROLES),
});

// POST — naya team member. Email ka account pehle se ho (business / sales partner) toh usi login mein judta hai, password wahi.
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const d = parsed.data;
    if (DEMO_EMAILS.includes(d.email)) return jsonError("This email cannot be used. Please use another email.", 400);

    const account = await db.user.findUnique({ where: { email: d.email }, select: { id: true, isActive: true, isSaasAdmin: true, teamMember: { select: { id: true } } } });
    if (account?.teamMember) return jsonError("This email is already in the team.", 400);
    if (account?.isSaasAdmin) return jsonError("This is an admin login. It already has Team Login.", 400);
    if (account && !account.isActive) return jsonError("This email cannot be used. Please use another email.", 400);

    const password = account ? undefined : tempPassword();
    const member = await db.$transaction(async (tx) => {
      const user = account ?? (await tx.user.create({ data: { name: d.name, email: d.email, password: await bcrypt.hash(password!, 12) } }));
      // Purana account apna hi password chalata hai
      return tx.teamMember.create({ data: { userId: user.id, role: d.role, mustChangePassword: !account, createdBy: auth.admin.email } });
    });
    // Password record mein nahi
    await logAdmin(request, auth.admin.id, "TEAM_ADD", "TeamMember", member.id, { name: d.name, email: d.email, role: d.role, sameLogin: !!account });
    return NextResponse.json({ success: true, data: { id: member.id, name: d.name, email: d.email, password, sameLogin: !!account } });
  } catch (error) {
    console.error("Team member add failed:", error);
    return jsonError("Could not add the team member", 500);
  }
}

const id = z.string().uuid();
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setRole"), id, role: z.enum(TEAM_ROLES) }),
  z.object({ action: z.literal("setActive"), id, isActive: z.boolean() }),
  z.object({ action: z.literal("resetPassword"), id }),
  z.object({ action: z.literal("delete"), id }),
]);

export async function PATCH(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const body = parsed.data;
    const member = await db.teamMember.findUnique({ where: { id: body.id }, include: { user: { select: { name: true } } } });
    if (!member) return jsonError("Team member not found", 404);
    const name = member.user.name;
    const ok = (message: string, extra: Record<string, unknown> = {}) => NextResponse.json({ success: true, data: { message, ...extra } });
    const log = (action: string, details?: Record<string, unknown>) => logAdmin(request, auth.admin.id, action, "TeamMember", body.id, details);

    switch (body.action) {
      case "setRole": {
        await db.teamMember.update({ where: { id: body.id }, data: { role: body.role } });
        await log("TEAM_ROLE", { role: body.role });
        return ok("Saved");
      }

      case "setActive": {
        // Band = Team Login band, aur uske khole hue demo agli click pe band (har app ka getSession team dekhta hai).
        // Sirf team ka login ho toh login bhi band. Yahi login business / sales ka bhi ho toh woh chalta rehta hai.
        const shared = await teamLoginIsShared(member.userId);
        await db.$transaction([
          db.teamMember.update({ where: { id: body.id }, data: { isActive: body.isActive } }),
          ...(shared ? [] : [db.user.update({ where: { id: member.userId }, data: body.isActive ? { isActive: true } : { isActive: false, sessionVersion: { increment: 1 } } })]),
        ]);
        forgetMembership(member.userId);
        await log(body.isActive ? "TEAM_ON" : "TEAM_OFF", { sharedLogin: shared });
        if (body.isActive) return ok(`${name} can log in again`);
        return ok(shared ? `${name} is turned off in the team. Their other AADANT28 login still works.` : `${name} is turned off. Login and open demos have stopped.`);
      }

      case "resetPassword": {
        if (await teamLoginIsShared(member.userId)) {
          return jsonError("This login is also used for a business or the sales team. They can make a new password with \"Forgot password\" on the login page.", 400);
        }
        const password = tempPassword();
        await db.$transaction([
          db.user.update({ where: { id: member.userId }, data: { password: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } } }),
          db.teamMember.update({ where: { id: body.id }, data: { mustChangePassword: true } }),
        ]);
        forgetMembership(member.userId);
        await log("TEAM_PASSWORD_RESET");
        return ok("New password made", { password });
      }

      case "delete": {
        const shared = await teamLoginIsShared(member.userId);
        await db.$transaction(async (tx) => {
          await tx.teamMember.delete({ where: { id: body.id } });
          await tx.demoTicket.deleteMany({ where: { userId: member.userId } });
          // Sirf team ka login — poora hata do. Business / sales ka bhi login ho toh usse kuch nahi hota.
          if (!shared) {
            await tx.passwordResetToken.deleteMany({ where: { userId: member.userId } });
            await tx.pushSubscription.deleteMany({ where: { userId: member.userId } });
            await tx.user.delete({ where: { id: member.userId } });
          }
        });
        forgetMembership(member.userId);
        await log("TEAM_DELETE", { name, role: member.role, loginDeleted: !shared });
        return ok(shared ? `${name} is removed from the team. Their other AADANT28 login still works.` : `${name}'s team login is deleted`);
      }
    }
  } catch (error) {
    console.error("Team update failed:", error);
    return jsonError("Could not save", 500);
  }
}
