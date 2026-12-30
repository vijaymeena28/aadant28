// GYM ONLY — admin: gyms ki list (members, active, aaj ki hazri). Plan dena/band: /api/admin/plans
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { demoBusinessIds } from "@/lib/demo";
import { planStatuses } from "@/lib/admin-plans";

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const demoIds = await demoBusinessIds();

    const [clubs, plans] = await Promise.all([
      db.restaurant.findMany({
        // Team ka demo business (Admin → Team) is list mein nahi
        where: { businessType: "GYM", id: { notIn: demoIds } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          city: true,
          phone: true,
          isActive: true,
          createdAt: true,
          restaurantUsers: {
            where: { role: "OWNER" },
            select: { user: { select: { id: true, name: true, email: true, phone: true, isSaasAdmin: true } } },
          },
        },
      }),
      db.plan.findMany({ where: { isActive: true, product: "GYM" }, orderBy: { sortOrder: "asc" }, select: { id: true, displayName: true } }),
    ]);

    // Members / aaj ki hazri — gym (restaurantId) ke hisaab se
    const ids = clubs.map((c) => c.id);
    const IST = 5.5 * 3600000;
    const today = new Date(new Date(Date.now() + IST).toISOString().slice(0, 10) + "T00:00:00Z");
    const [statuses, memberCounts, activeCounts, todayCounts] = await Promise.all([
      planStatuses("GYM", clubs.map((c) => ({ id: c.id, owners: c.restaurantUsers.map((u) => u.user) }))),
      db.gymMember.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: ids }, leftAt: null }, _count: { _all: true } }),
      // Active = aaj chal raha plan
      db.gymMembership.findMany({ where: { restaurantId: { in: ids }, status: "ACTIVE", endDate: { gte: today } }, select: { restaurantId: true, memberId: true }, distinct: ["memberId"] }),
      db.gymAttendance.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: ids }, date: today }, _count: { _all: true } }),
    ]);
    const count = (rows: { restaurantId: string; _count: { _all: number } }[], id: string) => rows.find((r) => r.restaurantId === id)?._count._all ?? 0;

    const data = clubs.map((c) => {
      const p = statuses.get(c.id)!;
      return {
        id: c.id,
        name: c.name,
        city: c.city,
        phone: c.phone,
        isActive: c.isActive,
        createdAt: c.createdAt,
        members: count(memberCounts, c.id),
        activeMembers: activeCounts.filter((m) => m.restaurantId === c.id).length,
        today: count(todayCounts, c.id),
        owners: c.restaurantUsers.map((u) => ({ name: u.user.name, email: u.user.email, phone: u.user.phone })),
        status: p.status,
        validTill: p.validTill,
        plan: p.plan,
      };
    });

    return NextResponse.json({ success: true, data: { gyms: data, plans } });
  } catch (error) {
    console.error("Admin gyms error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
