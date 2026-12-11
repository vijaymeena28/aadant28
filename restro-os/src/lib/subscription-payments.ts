import { db } from "@/lib/db";
import { businessPlanWhere, firstBusinessIds } from "@/lib/subscription";

// Payment confirm → plan ACTIVE. Idempotent: checkout verify aur webhook dono call kar sakte hain
// Renewal: pehle se active plan hai toh naya period uske khatam hone ke baad se shuru
export async function activateSubscription(subscriptionId: string, razorpayPaymentId: string) {
  return db.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
    if (!sub) return null;
    if (sub.status === "ACTIVE") return sub;

    const now = new Date();
    // Kis business ka plan: khareedte waqt wala business; na ho toh owner ka PEHLA business (us app ka) — ek plan = ek business.
    // Ye function chaaron app ke payment sambhalta hai (webhook ek hi hai) — isliye sub.product se, PRODUCT se nahi
    const restaurantId =
      sub.restaurantId ?? (await firstBusinessIds([sub.userId], sub.product, tx)).get(sub.userId) ?? null;

    // Renewal: usi business (ya usi branch) ke chalte plan ke khatam hone ke baad se shuru — doosre business / branch /
    // product ka plan isme nahi judta (warna doosre business ka naya plan pehle business ke plan ke peeche lag jaata)
    const covers = sub.outletId
      ? { userId: sub.userId, product: sub.product, outletId: sub.outletId }
      : restaurantId
        ? await businessPlanWhere(restaurantId, [sub.userId], sub.product, tx)
        : { userId: sub.userId, product: sub.product, outletId: null, restaurantId: null };
    const current = await tx.subscription.findFirst({
      where: { ...covers, status: "ACTIVE", endDate: { gt: now }, id: { not: sub.id } },
      orderBy: { endDate: "desc" },
    });

    const startDate = current?.endDate && current.endDate > now ? current.endDate : now;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + sub.plan.duration);

    return tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: "ACTIVE",
        razorpayPaymentId,
        startDate,
        endDate,
        restaurantId,
      },
    });
  });
}

// Webhook se (payment.captured / order.paid) — Razorpay order id se subscription
export async function activateSubscriptionByOrder(razorpayOrderId: string, razorpayPaymentId: string) {
  const sub = await db.subscription.findFirst({ where: { razorpayOrderId } });
  if (!sub) return false;
  await activateSubscription(sub.id, razorpayPaymentId);
  return true;
}
