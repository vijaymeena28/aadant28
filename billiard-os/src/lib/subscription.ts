import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/product";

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

// User ka current active plan (latest end date wala) — sirf main branch wale (branch plan alag gine jaate hain)
// Sirf isi product (restaurant / hotel) ka — doosre product ka plan yahan nahi chalta
export async function activeSubscriptionForUser(userId: string) {
  return db.subscription.findFirst({
    where: { userId, product: PRODUCT, status: "ACTIVE", endDate: { gte: new Date() }, outletId: null },
    include: { plan: true },
    orderBy: { endDate: "desc" },
  });
}

// "Access hai" wala result 60 sec yaad rakho — har API call / polling pe 2-3 DB queries bachti hain.
// Sirf positive result cache hota hai: plan lete hi turant access milta hai; expire/cancel max 60 sec baad lagu.
const ACCESS_TTL_MS = 60_000;
const accessCache = new Map<string, number>();

function hasCachedAccess(key: string) {
  const expiresAt = accessCache.get(key);
  if (expiresAt && expiresAt > Date.now()) return true;
  if (expiresAt) accessCache.delete(key);
  return false;
}

function rememberAccess(key: string) {
  if (accessCache.size > 5000) accessCache.clear();
  accessCache.set(key, Date.now() + ACCESS_TTL_MS);
}

type Owner = { userId: string; user: { email: string; isSaasAdmin: boolean } };

function restaurantOwners(restaurantId: string): Promise<Owner[]> {
  return db.restaurantUser.findMany({
    where: { restaurantId, role: "OWNER" },
    select: { userId: true, user: { select: { email: true, isSaasAdmin: true } } },
  });
}

// Restaurant (main branch) ka plan — restaurant se linked ho ya kisi OWNER ne liya ho.
// outletId wale plan doosri branches ke hain — yahan nahi gine jaate.
export async function activeSubscriptionForRestaurant(restaurantId: string, owners?: Owner[]) {
  const list = owners ?? (await restaurantOwners(restaurantId));
  return db.subscription.findFirst({
    where: {
      status: "ACTIVE",
      endDate: { gte: new Date() },
      outletId: null,
      product: PRODUCT,
      OR: [{ restaurantId }, { userId: { in: list.map((o) => o.userId) } }],
    },
    include: { plan: true },
    orderBy: { endDate: "desc" },
  });
}

// Restaurant ke paas access hai? (enforcement off / free owner / active plan)
export async function restaurantHasAccess(restaurantId: string) {
  if (!subscriptionRequired()) return true;
  const key = `r:${restaurantId}`;
  if (hasCachedAccess(key)) return true;
  const owners = await restaurantOwners(restaurantId);
  const ok =
    owners.some((o) => isFreeUser(o.user)) || !!(await activeSubscriptionForRestaurant(restaurantId, owners));
  if (ok) rememberAccess(key);
  return ok;
}

// Doosri branch ka apna plan
export async function activeSubscriptionForOutlet(outletId: string) {
  return db.subscription.findFirst({
    where: { outletId, product: PRODUCT, status: "ACTIVE", endDate: { gte: new Date() } },
    include: { plan: true },
    orderBy: { endDate: "desc" },
  });
}

// Branch ke paas access? Main branch = restaurant ka plan; baaki = us branch ka apna plan
export async function outletHasAccess(restaurantId: string, outlet: { id: string; isMain: boolean } | null) {
  if (!outlet || outlet.isMain) return restaurantHasAccess(restaurantId);
  if (!subscriptionRequired()) return true;
  const key = `o:${outlet.id}`;
  if (hasCachedAccess(key)) return true;
  const owners = await restaurantOwners(restaurantId);
  const ok = owners.some((o) => isFreeUser(o.user)) || !!(await activeSubscriptionForOutlet(outlet.id));
  if (ok) rememberAccess(key);
  return ok;
}

// Logged-in user ke liye — dashboard layout yahi use karta hai
// user pehle se loaded ho (requireAuth) toh pass karo — ek query bachti hai
export async function userHasAccess(
  userId: string,
  restaurantId?: string,
  loadedUser?: { email: string; isSaasAdmin: boolean },
  outlet?: { id: string; isMain: boolean } | null
) {
  if (!subscriptionRequired()) return true;
  const key = `u:${userId}:${restaurantId ?? ""}:${outlet && !outlet.isMain ? outlet.id : ""}`;
  if (hasCachedAccess(key)) return true;
  const user =
    loadedUser ?? (await db.user.findUnique({ where: { id: userId }, select: { email: true, isSaasAdmin: true } }));
  if (!user) return false;
  let ok: boolean;
  if (isFreeUser(user)) ok = true;
  else if (restaurantId) ok = await outletHasAccess(restaurantId, outlet ?? null);
  // Abhi restaurant nahi bana — owner ne khud plan liya ho
  else ok = !!(await activeSubscriptionForUser(userId));
  if (ok) rememberAccess(key);
  return ok;
}
