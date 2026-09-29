import { db } from "@/lib/db";

// Subscription enforcement — bina active plan ke dashboard/ordering band
// SUBSCRIPTION_REQUIRED="false" (.env) se poora enforcement band ho jaata hai
// SUBSCRIPTION_FREE_EMAILS="a@x.com,b@y.com" — in accounts ko payment ki zaroorat nahi (testing / demo / Razorpay reviewer)

export function subscriptionRequired() {
  return process.env.SUBSCRIPTION_REQUIRED !== "false";
}

function freeEmails() {
  return (process.env.SUBSCRIPTION_FREE_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isFreeUser(user: { email: string; isSaasAdmin: boolean }) {
  return user.isSaasAdmin || freeEmails().includes(user.email.toLowerCase());
}

// User ka current active plan (latest end date wala)
export async function activeSubscriptionForUser(userId: string) {
  return db.subscription.findFirst({
    where: { userId, status: "ACTIVE", endDate: { gte: new Date() } },
    include: { plan: true },
    orderBy: { endDate: "desc" },
  });
}

// Restaurant ka plan — restaurant se linked ho ya kisi OWNER ne liya ho
export async function activeSubscriptionForRestaurant(restaurantId: string) {
  const owners = await db.restaurantUser.findMany({
    where: { restaurantId, role: "OWNER" },
    select: { userId: true },
  });
  return db.subscription.findFirst({
    where: {
      status: "ACTIVE",
      endDate: { gte: new Date() },
      OR: [{ restaurantId }, { userId: { in: owners.map((o) => o.userId) } }],
    },
    include: { plan: true },
    orderBy: { endDate: "desc" },
  });
}

// Restaurant ke paas access hai? (enforcement off / free owner / active plan)
export async function restaurantHasAccess(restaurantId: string) {
  if (!subscriptionRequired()) return true;
  const owners = await db.restaurantUser.findMany({
    where: { restaurantId, role: "OWNER" },
    include: { user: { select: { email: true, isSaasAdmin: true } } },
  });
  if (owners.some((o) => isFreeUser(o.user))) return true;
  return !!(await activeSubscriptionForRestaurant(restaurantId));
}

// Logged-in user ke liye — dashboard layout yahi use karta hai
export async function userHasAccess(userId: string, restaurantId?: string) {
  if (!subscriptionRequired()) return true;
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, isSaasAdmin: true } });
  if (!user) return false;
  if (isFreeUser(user)) return true;
  if (restaurantId) return restaurantHasAccess(restaurantId);
  // Abhi restaurant nahi bana — owner ne khud plan liya ho
  return !!(await activeSubscriptionForUser(userId));
}
