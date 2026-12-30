import type { BusinessType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/product";
import { DEMO_EMAIL } from "@/lib/demo";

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
  // AADANT28 team ka demo business — iska plan kabhi khatam nahi hota
  return user.isSaasAdmin || user.email === DEMO_EMAIL[PRODUCT] || freeEmails().includes(user.email.toLowerCase());
}

// Free list ka email — sign-up pe dekha jaata hai (bina email code ke is email se naya account nahi banta)
export function isFreeEmail(email: string) {
  return freeEmails().includes(email.trim().toLowerCase());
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

// EK PLAN = EK BUSINESS. Owner ke kai restaurant ek jagah dikhane hon toh Branches (har branch ka apna plan).
// Business banne se pehle liya plan (abhi kisi business se nahi juda) sirf owner ke PEHLE business (us app ka) ko chalata hai.
// 10 Dec 2026 se pehle kuch owners ne alag alag business bana liye the — ab har ek ko apna plan chahiye.
export async function firstBusinessIds(userIds: string[], product: BusinessType, client: Prisma.TransactionClient = db) {
  const first = new Map<string, string>();
  if (!userIds.length) return first;
  const rows = await client.restaurantUser.findMany({
    where: { userId: { in: userIds }, role: "OWNER", restaurant: { businessType: product } },
    select: { userId: true, restaurantId: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  for (const r of rows) if (!first.has(r.userId)) first.set(r.userId, r.restaurantId);
  return first;
}

// Is business (main branch) ko kaunse plan chalate hain: is business ke naam wale, aur — agar ye owner ka pehla business
// hai — owner ke bina-business wale. Branch (outletId) ke plan yahan nahi gine jaate.
export async function businessPlanWhere(
  restaurantId: string,
  ownerIds: string[],
  product: BusinessType,
  client: Prisma.TransactionClient = db
): Promise<Prisma.SubscriptionWhereInput> {
  const first = await firstBusinessIds(ownerIds, product, client);
  const unlinked = ownerIds.filter((u) => first.get(u) === restaurantId);
  return {
    product,
    outletId: null,
    OR: [{ restaurantId }, ...(unlinked.length ? [{ restaurantId: null, userId: { in: unlinked } }] : [])],
  };
}

// Restaurant (main branch) ka plan — upar wale niyam se
export async function activeSubscriptionForRestaurant(restaurantId: string, owners?: Owner[]) {
  const list = owners ?? (await restaurantOwners(restaurantId));
  const covers = await businessPlanWhere(restaurantId, list.map((o) => o.userId), PRODUCT);
  return db.subscription.findFirst({
    where: { ...covers, status: "ACTIVE", endDate: { gte: new Date() } },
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
  // Plan nahi — naya account ho toh isi app ka free trial abhi shuru
  if (!ok) ok = await startFreeTrial(userId, restaurantId, outlet ?? null);
  if (ok) rememberAccess(key);
  return ok;
}

// ---------------------------------------------------------------------------
// FREE TRIAL — naye account ko har app (restaurant / hotel / gym / billiard) mein ek baar FREE_TRIAL_DAYS din free.
// Register wale din se ginte hain; har app mein pehli baar dashboard / setup khulte hi us app ka plan banta hai (sirf bache hue din).
// FREE_TRIAL_DAYS="0" (.env) = band. FREE_TRIAL_FROM = is din ke baad bane accounts ko hi (purane accounts ko nahi).

function freeTrialDays() {
  const days = Number(process.env.FREE_TRIAL_DAYS ?? 7);
  return Number.isFinite(days) && days > 0 ? Math.floor(days) : 0;
}

function freeTrialFrom() {
  const from = new Date(process.env.FREE_TRIAL_FROM || "2026-11-01T00:00:00+05:30");
  return isNaN(from.getTime()) ? new Date("2026-11-01T00:00:00+05:30") : from;
}

// Trial diya toh true. Staff / doosri branch / pehle plan le chuka account / purana account — false.
async function startFreeTrial(
  userId: string,
  restaurantId: string | undefined,
  outlet: { id: string; isMain: boolean } | null
) {
  const days = freeTrialDays();
  if (!days) return false;
  // Doosri branch ka plan alag hota hai — trial sirf main business pe
  if (outlet && !outlet.isMain) return false;

  try {
    const user = await db.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
    if (!user || user.createdAt < freeTrialFrom()) return false;
    // Trial register wale din se ginte hain — doosra app baad mein khole toh bache hue din hi milte hain
    const endDate = new Date(user.createdAt.getTime() + days * 86400000);
    if (endDate <= new Date()) return false;

    if (restaurantId) {
      const membership = await db.restaurantUser.findUnique({
        where: { userId_restaurantId: { userId, restaurantId } },
        select: { role: true },
      });
      if (membership?.role !== "OWNER") return false;
    }

    const plan = await db.plan.findFirst({
      where: { product: PRODUCT, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
      select: { id: true },
    });
    if (!plan) return false;

    return await db.$transaction(async (tx) => {
      // Ek saath kai request aayein (dashboard + API) toh bhi ek hi trial bane
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`free-trial:${userId}:${PRODUCT}`}))`;

      // Is app mein pehle kabhi plan raha (paid / trial code / admin / free trial) — dobara free nahi
      const earlier = await tx.subscription.findFirst({
        where: {
          product: PRODUCT,
          status: { notIn: ["PENDING", "FAILED"] },
          OR: restaurantId ? [{ userId }, { restaurantId }] : [{ userId }],
        },
        select: { id: true },
      });
      if (earlier) return false;

      await tx.subscription.create({
        data: {
          userId,
          restaurantId: restaurantId || null,
          planId: plan.id,
          product: PRODUCT,
          status: "ACTIVE",
          amount: 0,
          source: "FREE_TRIAL",
          note: `${days}-day free trial`,
          startDate: new Date(),
          endDate,
        },
      });
      return true;
    });
  } catch (err) {
    // Trial na lag paye toh bas plan wala page — login band nahi karna
    console.error("Free trial error:", err);
    return false;
  }
}
