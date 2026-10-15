import { db } from "@/lib/db";
import { notifyRestaurant } from "@/lib/push";
import { placeLabel } from "@/lib/place-label";

// Kitchen der alert — order X minute se kitchen mein pada hai toh owner/staff ko EK baar notification.
// Dashboard ki pending polling (har 5 sec) se chalta hai; delayAlertedAt se dobara nahi jaata.
const lastCheck = new Map<string, number>();

export async function checkKitchenDelays(restaurantId: string) {
  // Har poll pe nahi — ek restaurant ke liye 30 sec mein ek baar kaafi
  const now = Date.now();
  if (now - (lastCheck.get(restaurantId) ?? 0) < 30_000) return;
  lastCheck.set(restaurantId, now);

  const restaurant = await db.restaurant.findUnique({ where: { id: restaurantId }, select: { kitchenAlertMinutes: true } });
  const minutes = restaurant?.kitchenAlertMinutes ?? 15;
  if (!minutes) return;

  const late = await db.order.findMany({
    where: {
      restaurantId,
      status: { in: ["NEW", "ACCEPTED", "PREPARING"] },
      delayAlertedAt: null,
      createdAt: { lt: new Date(Date.now() - minutes * 60_000), gte: new Date(Date.now() - 12 * 3600_000) },
    },
    select: { id: true, orderNumber: true, outletId: true, session: { select: { table: { select: { label: true } } } } },
    take: 10,
  });

  for (const o of late) {
    // Do dashboard ek saath poll karein toh bhi ek hi notification
    const claimed = await db.order.updateMany({ where: { id: o.id, delayAlertedAt: null }, data: { delayAlertedAt: new Date() } });
    if (!claimed.count) continue;
    await notifyRestaurant(restaurantId, {
      title: `${placeLabel(o.session.table.label)} — order #${o.orderNumber} waiting ${minutes}+ min`,
      body: "This order is still not ready. Please check the kitchen.",
      url: "/billiard/dashboard/kot",
      tag: `late-${o.id}`,
    }, "orders", o.outletId).catch((err) => console.error("Delay push error:", err));
  }
}
