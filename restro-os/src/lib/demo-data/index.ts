import { randomBytes, randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import type { BusinessType } from "@prisma/client";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { DEMO_EMAIL } from "@/lib/demo";
import { blobConfigured } from "@/lib/menu-images";
import { DEMO_BUSINESS, makeKit, type Kit, type Tx } from "./kit";
import { seedBilliard } from "./billiard";
import { seedGym } from "./gym";
import { seedHotel } from "./hotel";
import { seedRestaurant } from "./restaurant";

// ===========================================================================
// AADANT28 team ke common demo business (Admin → Team → "Demo accounts").
// refreshDemo: us app ka demo pehli baar banata hai, ya uska saara data hata ke aaj ki tareekh ka naya sample data.
// Sirf wahi business chhoota hai jo demo_businesses table mein likha hai — kisi grahak ka business kabhi nahi.
// ===========================================================================

const SEED: Record<BusinessType, (k: Kit) => Promise<unknown>> = { RESTAURANT: seedRestaurant, HOTEL: seedHotel, BILLIARD: seedBilliard, GYM: seedGym };

export class DemoError extends Error {}

export async function refreshDemo(product: BusinessType) {
  const password = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
  const photos = await db.$transaction(
    async (tx) => {
      // Do admin ek saath dabayein toh ek ke baad ek
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`demo:${product}`}))`;
      const info = DEMO_BUSINESS[product];
      const demo = await tx.demoBusiness.findUnique({ where: { product } });
      const email = DEMO_EMAIL[product];
      const user = await tx.user.findUnique({ where: { email }, select: { id: true } });
      // Pata pehle se kisi aur ka (hona nahi chahiye) — haath mat lagao
      if (user && user.id !== demo?.userId) throw new DemoError("The demo login already exists but is not linked. Nothing was changed.");

      const U = demo?.userId ?? randomUUID();
      const R = demo?.restaurantId ?? randomUUID();
      const old = demo ? await wipe(tx, R) : [];

      if (!user) await tx.user.create({ data: { id: U, email, name: "Demo Owner", password } });
      await tx.restaurant.create({
        data: { ...info.more, id: R, name: info.name, slug: info.slug, businessType: product, description: info.description, address: "MI Road", city: "Jaipur", reportHour: null, prepNotifyHour: null },
      });
      await tx.restaurantUser.create({ data: { userId: U, restaurantId: R, role: "OWNER" } });
      const outlet = await tx.outlet.create({ data: { restaurantId: R, name: info.branch, address: "MI Road", city: "Jaipur" } });
      await tx.demoBusiness.upsert({ where: { product }, create: { product, restaurantId: R, userId: U }, update: { restaurantId: R, userId: U, refreshedAt: new Date() } });
      await SEED[product](makeKit(tx, { R, O: outlet.id, U }));
      return old;
    },
    { timeout: 55_000, maxWait: 10_000 }
  );
  // Team ne demo mein jo photo daali thi (Blob) — record gaya toh file bhi
  if (photos.length && blobConfigured()) await del(photos).catch((err) => console.error("Demo photo delete error:", err));
}

// Demo business ka sab kuch hatao (business ki row bhi — wahi id se dobara banti hai, isliye khule hue demo login chalte rehte hain).
// Kram zaroori: jin table ke beech rok (RESTRICT) hai, pehle andar wali. Naya table bane jisme restaurantId / outletId ho toh yahan bhi jodo.
async function wipe(tx: Tx, R: string) {
  const where = { restaurantId: R };
  const outletIds = (await tx.outlet.findMany({ where, select: { id: true } })).map((o) => o.id);
  const branch = { outletId: { in: outletIds } };

  const urls = [
    ...(await tx.menuItem.findMany({ where: { ...branch, image: { contains: R } }, select: { image: true } })).map((m) => m.image),
    ...(await tx.gymMember.findMany({ where: { ...where, photo: { contains: R } }, select: { photo: true } })).map((m) => m.photo),
    (await tx.restaurant.findUnique({ where: { id: R }, select: { logo: true } }))?.logo,
  ].filter((u): u is string => !!u && /^https:\/\/[^/]+\.blob\.vercel-storage\.com\//.test(u) && u.includes(R));

  // Khana / canteen
  await tx.invoice.deleteMany({ where });
  await tx.order.deleteMany({ where });
  await tx.diningSession.deleteMany({ where });
  await tx.onlinePayment.deleteMany({ where });
  await tx.siteCheckout.deleteMany({ where });
  await tx.reservation.deleteMany({ where });
  await tx.tableCall.deleteMany({ where });
  await tx.guestFeedback.deleteMany({ where });
  await tx.offerSend.deleteMany({ where: { offerId: { in: (await tx.offer.findMany({ where, select: { id: true } })).map((o) => o.id) } } });
  await tx.offer.deleteMany({ where });
  await tx.priceChange.deleteMany({ where });
  await tx.customer.deleteMany({ where });
  await tx.loyaltyProgram.deleteMany({ where });
  await tx.loyaltyReward.deleteMany({ where });
  await tx.loyaltyTier.deleteMany({ where });
  await tx.stockItem.deleteMany({ where });
  await tx.supplier.deleteMany({ where });
  await tx.inventorySettings.deleteMany({ where });
  // Staff
  await tx.staffMember.deleteMany({ where });
  await tx.shift.deleteMany({ where });
  // Hotel
  await tx.externalBlock.deleteMany({ where: { roomId: { in: (await tx.room.findMany({ where, select: { id: true } })).map((r) => r.id) } } });
  await tx.roomCalendarImport.deleteMany({ where });
  await tx.hourlyStay.deleteMany({ where });
  await tx.hourlySetting.deleteMany({ where });
  await tx.booking.deleteMany({ where });
  await tx.bookingRequest.deleteMany({ where });
  await tx.bookingGroup.deleteMany({ where });
  await tx.guest.deleteMany({ where });
  await tx.room.deleteMany({ where });
  await tx.roomType.deleteMany({ where });
  await tx.rateOverride.deleteMany({ where: branch });
  await tx.pricingRule.deleteMany({ where });
  await tx.discountRequest.deleteMany({ where });
  await tx.cashShift.deleteMany({ where });
  await tx.maintenanceTicket.deleteMany({ where });
  await tx.lostItem.deleteMany({ where });
  await tx.hotelStockMove.deleteMany({ where: { stockId: { in: (await tx.hotelStock.findMany({ where, select: { id: true } })).map((s) => s.id) } } });
  await tx.hotelStock.deleteMany({ where });
  await tx.hotelStaffPermission.deleteMany({ where });
  await tx.hotelWhatsApp.deleteMany({ where });
  await tx.whatsAppMessage.deleteMany({ where });
  await tx.otaEmail.deleteMany({ where });
  await tx.otaEmailInbox.deleteMany({ where });
  await tx.otaCount.deleteMany({ where: branch });
  await tx.otaCountSetting.deleteMany({ where });
  // Gym
  await tx.gymPayment.deleteMany({ where });
  await tx.gymMember.deleteMany({ where });
  await tx.gymPlan.deleteMany({ where });
  await tx.gymSettings.deleteMany({ where });
  await tx.gymInquiry.deleteMany({ where });
  await tx.gymJoinRequest.deleteMany({ where });
  await tx.gymReminder.deleteMany({ where });
  await tx.gymMemberPush.deleteMany({ where });
  await tx.gymExpense.deleteMany({ where });
  await tx.gymChart.deleteMany({ where });
  await tx.gymPtSession.deleteMany({ where });
  await tx.gymProduct.deleteMany({ where });
  await tx.gymClass.deleteMany({ where });
  await tx.gymReview.deleteMany({ where });
  await tx.gymChallenge.deleteMany({ where });
  // Sab app
  await tx.qrOrder.deleteMany({ where });
  await tx.sitePhoto.deleteMany({ where });
  await tx.businessSite.deleteMany({ where });
  await tx.paymentSettings.deleteMany({ where });
  await tx.pushSubscription.deleteMany({ where });
  await tx.subscription.deleteMany({ where });
  await tx.auditLog.deleteMany({ where });
  // Order / bill / booking number phir 1 se ("order:<business>:<din>", "booking:<branch>"...)
  for (const id of [R, ...outletIds]) await tx.$executeRaw`DELETE FROM counters WHERE key LIKE ${`%:${id}%`} AND key NOT LIKE 'rl:%'`;
  // Branch, area, table, menu, game, booking QR, member link — business ke saath hatte hain
  await tx.restaurant.delete({ where: { id: R } });
  return urls;
}
