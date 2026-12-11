import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { BUSINESS } from "@/lib/business";
import { emailLayout, sendEmail } from "@/lib/email";

// DPDP — owner ka "Delete my account" (Settings). Ek login chaaron app ka hai, isliye poora AADANT28 account band hota hai.
// Turant: login band (har device se logout), owner ke business (jinka wo akela owner hai) band — QR menu / booking link /
// staff login sab ruk jaate hain. 30 din baad restaurant app ka raat wala cron (lib/account-purge.ts) personal data hatata
// hai; GST bill, hotel guest register aur plan ke payment record kanoon / hisaab ke liye rehte hain.
// 30 din ke andar galti se kiya ho: support pe email — wapas chalu karne ke steps account-purge.ts mein.

export const DELETE_GRACE_DAYS = 30;
export const DELETE_REQUEST_ACTION = "ACCOUNT_DELETE_REQUEST";

export type ClosedBusiness = { id: string; name: string; product: string; outlets: string[]; members: string[] };

export async function requestAccountDeletion(
  userId: string,
  password: string,
  ip: string
): Promise<{ ok: true; purgeAfter: Date } | { ok: false; error: string; status: number }> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, password: true, isActive: true, isSaasAdmin: true, sessionVersion: true },
  });
  if (!user || !user.isActive) return { ok: false, error: "Account not found", status: 404 };
  if (!(await bcrypt.compare(password, user.password))) return { ok: false, error: "The password is not correct", status: 400 };
  if (user.isSaasAdmin) {
    return { ok: false, error: "Admin accounts cannot be deleted here. Please email " + BUSINESS.email + ".", status: 400 };
  }
  if (await db.salesAgent.findUnique({ where: { userId }, select: { id: true } })) {
    return { ok: false, error: "This account is also a sales partner account. Please email " + BUSINESS.email + " to close it.", status: 400 };
  }

  const purgeAfter = new Date(Date.now() + DELETE_GRACE_DAYS * 86_400_000);
  const owned = await db.restaurantUser.findMany({
    where: { userId, role: "OWNER" },
    select: { restaurantId: true, restaurant: { select: { name: true, businessType: true } } },
  });

  await db.$transaction(async (tx) => {
    const closed: ClosedBusiness[] = [];
    for (const o of owned) {
      // Business ka koi aur chalu owner hai — business chalta rahe, sirf is owner ka login hate
      const otherOwner = await tx.restaurantUser.findFirst({
        where: { restaurantId: o.restaurantId, role: "OWNER", isActive: true, userId: { not: userId }, user: { isActive: true } },
        select: { id: true },
      });
      if (otherOwner) continue;
      // Jo chalu the wahi yaad rakho — wapas chalu karte waqt sirf wahi (pehle se band staff band hi rahe)
      const outlets = await tx.outlet.findMany({ where: { restaurantId: o.restaurantId, isActive: true }, select: { id: true } });
      const members = await tx.restaurantUser.findMany({ where: { restaurantId: o.restaurantId, isActive: true }, select: { id: true } });
      await tx.restaurant.update({ where: { id: o.restaurantId }, data: { isActive: false } });
      await tx.outlet.updateMany({ where: { id: { in: outlets.map((x) => x.id) } }, data: { isActive: false } });
      await tx.restaurantUser.updateMany({ where: { id: { in: members.map((x) => x.id) } }, data: { isActive: false } });
      closed.push({ id: o.restaurantId, name: o.restaurant.name, product: o.restaurant.businessType, outlets: outlets.map((x) => x.id), members: members.map((x) => x.id) });
    }
    // Login band + har device ka purana cookie bekaar
    await tx.user.update({ where: { id: userId }, data: { isActive: false, sessionVersion: { increment: 1 } } });
    await tx.auditLog.create({
      data: {
        userId,
        action: DELETE_REQUEST_ACTION,
        entity: "User",
        entityId: userId,
        ipAddress: ip.slice(0, 64),
        details: { purgeAfter: purgeAfter.toISOString(), businesses: closed },
      },
    });
  });

  const day = purgeAfter.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  await sendEmail(
    user.email,
    `Your ${BUSINESS.brand} account is closed`,
    emailLayout(
      "Your account is closed",
      `<p>Hi ${escapeHtml(user.name)},</p>
       <p>As you asked, we have closed your ${BUSINESS.brand} account. You can no longer log in, and your business pages and staff logins are turned off.</p>
       <p>On <b>${day}</b> we will delete your personal data and your customers' data. Bills and tax invoices are kept as GST law requires, and a hotel's guest register is kept as the law requires.</p>
       <p>If this was a mistake, email <a href="mailto:${BUSINESS.email}">${BUSINESS.email}</a> before ${day} and we will turn your account back on.</p>`
    ),
    `Hi ${user.name},\n\nAs you asked, we have closed your ${BUSINESS.brand} account. You can no longer log in, and your business pages and staff logins are turned off.\n\nOn ${day} we will delete your personal data and your customers' data. Bills and tax invoices are kept as GST law requires, and a hotel's guest register is kept as the law requires.\n\nIf this was a mistake, email ${BUSINESS.email} before ${day} and we will turn your account back on.`
  ).catch((err) => console.error("Account closed email error:", err));

  return { ok: true, purgeAfter };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}
