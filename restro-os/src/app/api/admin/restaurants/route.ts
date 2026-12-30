// RESTAURANT ONLY — admin: restaurants ki list (hotel alag: /api/admin/hotels). Plan dena/band: /api/admin/plans
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { demoBusinessIds } from "@/lib/demo";
import { planStatuses } from "@/lib/admin-plans";

// GET — Saare restaurants + owner + plan kab tak valid
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const demoIds = await demoBusinessIds();

    const [restaurants, plans] = await Promise.all([
      db.restaurant.findMany({
        // Team ka demo business (Admin → Team) is list mein nahi
        where: { businessType: "RESTAURANT", id: { notIn: demoIds } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          phone: true,
          isActive: true,
          createdAt: true,
          restaurantUsers: {
            where: { role: "OWNER" },
            select: { user: { select: { id: true, name: true, email: true, phone: true, isSaasAdmin: true } } },
          },
          _count: { select: { orders: true } },
        },
      }),
      db.plan.findMany({ where: { isActive: true, product: "RESTAURANT" }, orderBy: { sortOrder: "asc" }, select: { id: true, displayName: true } }),
    ]);

    const statuses = await planStatuses("RESTAURANT", restaurants.map((r) => ({ id: r.id, owners: r.restaurantUsers.map((u) => u.user) })));

    const data = restaurants.map((r) => {
      const owners = r.restaurantUsers.map((u) => u.user);
      const p = statuses.get(r.id)!;
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        city: r.city,
        phone: r.phone,
        isActive: r.isActive,
        createdAt: r.createdAt,
        orders: r._count.orders,
        owners: owners.map((o) => ({ name: o.name, email: o.email, phone: o.phone })),
        status: p.status,
        validTill: p.validTill,
        plan: p.plan,
      };
    });

    return NextResponse.json({ success: true, data: { restaurants: data, plans } });
  } catch (error) {
    console.error("Admin restaurants error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
