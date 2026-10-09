import { db } from "@/lib/db";

// Payment confirm → plan ACTIVE. Idempotent: checkout verify aur webhook dono call kar sakte hain
// Renewal: pehle se active plan hai toh naya period uske khatam hone ke baad se shuru
export async function activateSubscription(subscriptionId: string, razorpayPaymentId: string) {
  return db.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
    if (!sub) return null;
    if (sub.status === "ACTIVE") return sub;

    const now = new Date();
    const current = await tx.subscription.findFirst({
      // Usi branch + usi product ke chalte plan ke baad se shuru (doosri branch / doosre product ka plan isme nahi judta)
      where: {
        userId: sub.userId,
        product: sub.product,
        status: "ACTIVE",
        endDate: { gt: now },
        id: { not: sub.id },
        outletId: sub.outletId,
      },
      orderBy: { endDate: "desc" },
    });

    const startDate = current?.endDate && current.endDate > now ? current.endDate : now;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + sub.plan.duration);

    // Owner ka usi product ka business (restaurant / hotel) ho toh plan usse jodo
    // Ye function dono product ke payment sambhalta hai (webhook ek hi hai) — isliye sub.product se, PRODUCT se nahi
    const ownerRestaurant = sub.restaurantId
      ? null
      : await tx.restaurantUser.findFirst({
          where: { userId: sub.userId, role: "OWNER", isActive: true, restaurant: { businessType: sub.product } },
        });

    return tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: "ACTIVE",
        razorpayPaymentId,
        startDate,
        endDate,
        restaurantId: sub.restaurantId ?? ownerRestaurant?.restaurantId ?? null,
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
