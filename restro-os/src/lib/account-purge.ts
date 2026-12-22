import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { blobConfigured } from "@/lib/menu-images";
import { DELETE_GRACE_DAYS, DELETE_REQUEST_ACTION, type ClosedBusiness } from "@/lib/account-delete";

// DPDP — "Delete my account" ke 30 din baad personal data hatana (restaurant app ka raat wala cron; DB chaaron app ka ek).
// Hatata hai: grahak (restaurant / billiard), reservations, feedback, delivery address, gym members (+ photo) / inquiries /
// join requests, hotel booking requests + ID photos, hotel ki website (+ photos), OTA emails, WhatsApp number, payment settings (UPI / keys), staff ka HR
// data, supplier / group ke phone, business ka phone / email. Owner aur staff ke login ki pehchaan mita deta hai (naam
// "Deleted user", email badal, phone khaali) — row rehti hai taaki bill / record na tootein.
// Rehta hai (kanoon / hisaab): bills + tax invoices, hotel guest register (guests + bookings), plan ke payment record,
// QR stand ke order, menu / rooms / plans jaisa business ka (personal nahi) data — account band hai, koi dekh nahi sakta.
//
// 30 din ke andar WAPAS CHALU (owner ne email kiya): Admin → Settings → "Closed accounts" → Open again
// (pendingClosedAccounts + restoreClosedAccount, /api/admin/closed-accounts).

const PURGED = "ACCOUNT_PURGED";
const CANCELLED = "ACCOUNT_DELETE_CANCELLED";

export async function purgeClosedAccounts(limit = 20) {
  const cutoff = new Date(Date.now() - DELETE_GRACE_DAYS * 86_400_000);
  const requests = await db.auditLog.findMany({
    where: { action: DELETE_REQUEST_ACTION, createdAt: { lt: cutoff } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  let purged = 0;
  for (const r of requests) {
    if (purged >= limit) break;
    const userId = r.entityId;
    if (!userId) continue;
    if (await db.auditLog.findFirst({ where: { entityId: userId, action: PURGED }, select: { id: true } })) continue;
    if (await db.auditLog.findFirst({ where: { entityId: userId, action: CANCELLED, createdAt: { gt: r.createdAt } }, select: { id: true } })) continue;
    const user = await db.user.findUnique({ where: { id: userId }, select: { isActive: true } });
    // Wapas chalu ho gaya (ya hai hi nahi) — chhodo
    if (!user || user.isActive) continue;

    const listed = ((r.details as { businesses?: ClosedBusiness[] } | null)?.businesses ?? []).map((b) => b?.id).filter(Boolean);
    // Sirf wahi business jo abhi bhi band hain (wapas chalu kiya hua business nahi chhoote)
    const ids = (await db.restaurant.findMany({ where: { id: { in: listed }, isActive: false }, select: { id: true } })).map((b) => b.id);
    const where = { restaurantId: { in: ids } };

    // Logins: owner hamesha; staff tab jab unka aur kahin chalu kaam nahi, aur admin / sales partner nahi
    const members = ids.length ? await db.restaurantUser.findMany({ where, select: { userId: true } }) : [];
    const people = [userId];
    for (const uid of new Set(members.map((m) => m.userId))) {
      if (uid === userId) continue;
      const elsewhere = await db.restaurantUser.findFirst({ where: { userId: uid, isActive: true, restaurantId: { notIn: ids } }, select: { id: true } });
      const u = await db.user.findUnique({ where: { id: uid }, select: { isSaasAdmin: true } });
      const sales = await db.salesAgent.findUnique({ where: { userId: uid }, select: { id: true } });
      // Staff ne isi login se apna plan liya hai (business abhi banaya nahi) — uska login nahi mitate
      const ownPlan = await db.subscription.findFirst({ where: { userId: uid, status: "ACTIVE", endDate: { gte: new Date() } }, select: { id: true } });
      if (!elsewhere && !u?.isSaasAdmin && !sales && !ownPlan) people.push(uid);
    }
    const photos = ids.length
      ? (await db.gymMember.findMany({ where: { ...where, NOT: { photo: null } }, select: { photo: true } })).map((m) => m.photo!)
      : [];
    // Hotel ki apni website ki photos (Blob) — site ke saath hatti hain
    if (ids.length) photos.push(...(await db.sitePhoto.findMany({ where, select: { url: true } })).map((p) => p.url));
    const hashes = await Promise.all(people.map(() => bcrypt.hash(randomBytes(24).toString("hex"), 10)));

    await db.$transaction(
      async (tx) => {
        if (ids.length) {
          await tx.customer.deleteMany({ where });
          await tx.reservation.deleteMany({ where });
          await tx.guestFeedback.deleteMany({ where });
          await tx.diningSession.updateMany({ where: { ...where, NOT: { deliveryAddress: null } }, data: { deliveryAddress: null } });
          await tx.gymInquiry.deleteMany({ where });
          await tx.gymJoinRequest.deleteMany({ where });
          await tx.gymMember.deleteMany({ where });
          await tx.guestDocument.deleteMany({ where: { OR: [{ booking: where }, { request: where }] } });
          await tx.bookingRequest.deleteMany({ where });
          await tx.otaEmail.deleteMany({ where });
          await tx.otaEmailInbox.deleteMany({ where });
          await tx.hotelWhatsApp.deleteMany({ where });
          await tx.paymentSettings.deleteMany({ where });
          await tx.sitePhoto.deleteMany({ where });
          await tx.siteCheckout.deleteMany({ where });
          await tx.businessSite.deleteMany({ where });
          await tx.staffMember.deleteMany({ where });
          await tx.supplier.updateMany({ where, data: { phone: null } });
          await tx.bookingGroup.updateMany({ where, data: { contactPhone: "", companyAddress: null } });
          await tx.pushSubscription.deleteMany({ where });
          await tx.restaurant.updateMany({ where: { id: { in: ids } }, data: { email: null, phone: null } });
          await tx.outlet.updateMany({ where, data: { phone: null } });
        }
        for (let i = 0; i < people.length; i++) {
          await tx.user.update({
            where: { id: people[i] },
            data: {
              name: "Deleted user",
              email: `deleted-${people[i]}@deleted.aadant28.invalid`,
              phone: null,
              password: hashes[i],
              isActive: false,
              sessionVersion: { increment: 1 },
            },
          });
        }
        await tx.passwordResetToken.deleteMany({ where: { userId: { in: people } } });
        await tx.pushSubscription.deleteMany({ where: { userId: { in: people } } });
        await tx.auditLog.create({
          data: { action: PURGED, entity: "User", entityId: userId, details: { businesses: ids, loginsCleared: people.length } },
        });
      },
      { timeout: 60_000, maxWait: 20_000 }
    );
    // Gym member photo + hotel website ki photos (Blob). Hotel ID photo ki Blob file hotel app ki roz ki safai hatati hai (bina record wali)
    const own = photos.filter((u) => /\.blob\.vercel-storage\.com\//.test(u));
    if (own.length && blobConfigured()) await del(own).catch((err) => console.error("Account purge photo delete error:", err));
    purged++;
  }
  return purged;
}

// 30 din ke andar galti se delete — sab wapas jaisa tha (sirf jo chalu the wahi chalu). Purge ho chuka ho toh kuch nahi.
// Admin ke liye — owner ne band kiye, abhi 30 din ke andar (data abhi hata nahi)
export async function pendingClosedAccounts() {
  const requests = await db.auditLog.findMany({
    where: { action: DELETE_REQUEST_ACTION, createdAt: { gt: new Date(Date.now() - (DELETE_GRACE_DAYS + 7) * 86_400_000) } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const seen = new Set<string>();
  const rows: { userId: string; name: string; email: string; closedAt: Date; deleteOn: Date; businesses: string[] }[] = [];
  for (const r of requests) {
    const userId = r.entityId;
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    const [user, done] = await Promise.all([
      db.user.findUnique({ where: { id: userId }, select: { name: true, email: true, isActive: true } }),
      db.auditLog.findFirst({ where: { entityId: userId, action: { in: [PURGED, CANCELLED] }, createdAt: { gt: r.createdAt } }, select: { id: true } }),
    ]);
    if (!user || user.isActive || done) continue;
    const ids = ((r.details as { businesses?: ClosedBusiness[] } | null)?.businesses ?? []).map((b) => b?.id).filter(Boolean);
    const names = ids.length ? await db.restaurant.findMany({ where: { id: { in: ids } }, select: { name: true } }) : [];
    rows.push({
      userId,
      name: user.name,
      email: user.email,
      closedAt: r.createdAt,
      deleteOn: new Date(r.createdAt.getTime() + DELETE_GRACE_DAYS * 86_400_000),
      businesses: names.map((n) => n.name),
    });
  }
  return rows;
}

export async function restoreClosedAccount(userId: string) {
  const req = await db.auditLog.findFirst({ where: { action: DELETE_REQUEST_ACTION, entityId: userId }, orderBy: { createdAt: "desc" } });
  if (!req) return { ok: false as const, error: "No delete request for this account" };
  if (await db.auditLog.findFirst({ where: { entityId: userId, action: PURGED }, select: { id: true } })) {
    return { ok: false as const, error: "Already deleted — cannot restore" };
  }
  const businesses = (req.details as { businesses?: ClosedBusiness[] } | null)?.businesses ?? [];
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { isActive: true } });
    for (const b of businesses) {
      await tx.restaurant.update({ where: { id: b.id }, data: { isActive: true } });
      await tx.outlet.updateMany({ where: { id: { in: b.outlets } }, data: { isActive: true } });
      await tx.restaurantUser.updateMany({ where: { id: { in: b.members } }, data: { isActive: true } });
    }
    await tx.auditLog.create({ data: { userId, action: CANCELLED, entity: "User", entityId: userId } });
  });
  return { ok: true as const, businesses: businesses.length };
}
