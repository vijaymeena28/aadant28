// BILLIARD ONLY — admin: billiard clubs ki list (game tables, games ki ginti ke saath). Plan dena/band: /api/admin/plans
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
        where: { businessType: "BILLIARD", id: { notIn: demoIds } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          city: true,
          phone: true,
          isActive: true,
          createdAt: true,
          outlets: { select: { id: true } },
          restaurantUsers: {
            where: { role: "OWNER" },
            select: { user: { select: { id: true, name: true, email: true, phone: true, isSaasAdmin: true } } },
          },
        },
      }),
      db.plan.findMany({ where: { isActive: true, product: "BILLIARD" }, orderBy: { sortOrder: "asc" }, select: { id: true, displayName: true } }),
    ]);

    // Table / game outlet se jude hain — outlet → club
    const clubOf = new Map(clubs.flatMap((c) => c.outlets.map((o) => [o.id, c.id] as const)));
    const outletIds = [...clubOf.keys()];
    const [statuses, tableCounts, gameCounts, playing] = await Promise.all([
      planStatuses("BILLIARD", clubs.map((c) => ({ id: c.id, owners: c.restaurantUsers.map((u) => u.user) }))),
      db.table.groupBy({ by: ["outletId"], where: { outletId: { in: outletIds }, isActive: true, gameKind: { not: null } }, _count: { _all: true } }),
      db.gameSession.groupBy({ by: ["outletId"], where: { outletId: { in: outletIds }, status: "CLOSED" }, _count: { _all: true } }),
      db.gameSession.groupBy({ by: ["outletId"], where: { outletId: { in: outletIds }, status: "RUNNING" }, _count: { _all: true } }),
    ]);
    const count = (rows: { outletId: string; _count: { _all: number } }[], clubId: string) =>
      rows.filter((r) => clubOf.get(r.outletId) === clubId).reduce((a, r) => a + r._count._all, 0);

    const data = clubs.map((c) => {
      const p = statuses.get(c.id)!;
      return {
        id: c.id,
        name: c.name,
        city: c.city,
        phone: c.phone,
        isActive: c.isActive,
        createdAt: c.createdAt,
        tables: count(tableCounts, c.id),
        games: count(gameCounts, c.id),
        playing: count(playing, c.id),
        owners: c.restaurantUsers.map((u) => ({ name: u.user.name, email: u.user.email, phone: u.user.phone })),
        status: p.status,
        validTill: p.validTill,
        plan: p.plan,
      };
    });

    return NextResponse.json({ success: true, data: { clubs: data, plans } });
  } catch (error) {
    console.error("Admin billiards error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
