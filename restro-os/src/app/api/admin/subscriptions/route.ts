// SHARED (chaaron app) — admin: kisne plan liya aur kab khatam hoga, sab apps ek list mein (Admin → Subscriptions).
// Ek business (ya branch) = ek line, chahe kitni baar renew kiya ho. Sirf padhta hai; plan dena / band karna: /api/admin/plans
import { NextResponse } from "next/server";
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { DEMO_EMAILS, demoBusinessIds } from "@/lib/demo";
import { firstBusinessIds } from "@/lib/subscription";

const PRODUCTS: BusinessType[] = ["RESTAURANT", "HOTEL", "BILLIARD", "GYM"];

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const [demoIds, subs] = await Promise.all([
      demoBusinessIds(),
      db.subscription.findMany({
        // PENDING / FAILED = checkout khola par paisa nahi diya
        where: { status: { in: ["ACTIVE", "CANCELLED"] }, endDate: { not: null } },
        select: {
          id: true, userId: true, restaurantId: true, outletId: true, product: true, status: true, source: true,
          amount: true, startDate: true, endDate: true, createdAt: true, plan: { select: { displayName: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const uniq = (ids: (string | null)[]) => [...new Set(ids.filter((x): x is string => !!x))];

    // Business banne se pehle liya plan owner ke pehle business (us app ka) ka gina jaata hai
    const firstBy = new Map<BusinessType, Map<string, string>>();
    await Promise.all(
      PRODUCTS.map(async (p) => {
        const ids = uniq(subs.filter((s) => s.product === p && !s.restaurantId).map((s) => s.userId));
        firstBy.set(p, await firstBusinessIds(ids, p));
      })
    );
    const businessOf = (s: (typeof subs)[number]) => s.restaurantId ?? firstBy.get(s.product)?.get(s.userId) ?? null;

    const [users, businesses, outlets] = await Promise.all([
      db.user.findMany({ where: { id: { in: uniq(subs.map((s) => s.userId)) } }, select: { id: true, name: true, email: true, phone: true } }),
      db.restaurant.findMany({ where: { id: { in: uniq(subs.map(businessOf)) } }, select: { id: true, name: true, city: true, phone: true } }),
      db.outlet.findMany({ where: { id: { in: uniq(subs.map((s) => s.outletId)) } }, select: { id: true, name: true } }),
    ]);
    const userById = new Map(users.map((u) => [u.id, u]));
    const businessById = new Map(businesses.map((b) => [b.id, b]));
    const outletById = new Map(outlets.map((o) => [o.id, o]));

    const groups = new Map<string, typeof subs>();
    for (const s of subs) {
      const biz = businessOf(s);
      if (biz && demoIds.includes(biz)) continue;
      if (DEMO_EMAILS.includes(userById.get(s.userId)?.email ?? "")) continue;
      const key = `${s.product}:${s.outletId ? `o:${s.outletId}` : biz ? `r:${biz}` : `u:${s.userId}`}`;
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }

    const rows = [...groups].map(([key, list]) => {
      const payments = list.filter((s) => s.source === "PAYMENT" && Number(s.amount) > 0);
      // Access kab tak: chalte plan mein sabse aakhri tareekh (admin ke diye din bhi judte hain)
      const live = list.filter((s) => s.status === "ACTIVE");
      const last = (live.length ? live : list).reduce((a, b) => (b.endDate! > a.endDate! ? b : a));
      // Paisa dene wale ka plan = uski aakhri payment wala
      const shown = payments.at(-1) ?? last;
      const owner = userById.get(shown.userId);
      const bizId = businessOf(shown);
      const biz = bizId ? businessById.get(bizId) : undefined;
      return {
        key,
        product: shown.product,
        business: biz?.name ?? null,
        branch: shown.outletId ? outletById.get(shown.outletId)?.name ?? null : null,
        city: biz?.city ?? null,
        owner: owner ? { name: owner.name, email: owner.email, phone: owner.phone || biz?.phone || null } : null,
        plan: shown.plan.displayName,
        source: shown.source,
        paid: payments.length > 0,
        payments: payments.length,
        lastAmount: payments.length ? Number(payments.at(-1)!.amount) : 0,
        totalAmount: payments.reduce((t, s) => t + Number(s.amount), 0),
        takenOn: shown.createdAt,
        validTill: last.endDate!,
        extendedFree: payments.length > 0 && last.source !== "PAYMENT",
        endedByAdmin: !live.length,
      };
    });

    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error("Admin subscriptions error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
