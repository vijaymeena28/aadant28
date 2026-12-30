// HOTEL ONLY — admin: hotels ki list (rooms, bookings ki ginti ke saath). Plan dena/band: /api/admin/plans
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

    const [hotels, plans] = await Promise.all([
      db.restaurant.findMany({
        // Team ka demo business (Admin → Team) is list mein nahi
        where: { businessType: "HOTEL", id: { notIn: demoIds } },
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
      db.plan.findMany({ where: { isActive: true, product: "HOTEL" }, orderBy: { sortOrder: "asc" }, select: { id: true, displayName: true } }),
    ]);

    const ids = hotels.map((h) => h.id);
    const [statuses, roomCounts, bookingCounts, inHouse] = await Promise.all([
      planStatuses("HOTEL", hotels.map((h) => ({ id: h.id, owners: h.restaurantUsers.map((u) => u.user) }))),
      db.room.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: ids }, isActive: true }, _count: { _all: true } }),
      db.booking.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: ids } }, _count: { _all: true } }),
      db.booking.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: ids }, status: "CHECKED_IN" }, _count: { _all: true } }),
    ]);
    const count = (rows: { restaurantId: string; _count: { _all: number } }[], id: string) =>
      rows.find((r) => r.restaurantId === id)?._count._all ?? 0;

    const data = hotels.map((h) => {
      const p = statuses.get(h.id)!;
      return {
        id: h.id,
        name: h.name,
        city: h.city,
        phone: h.phone,
        isActive: h.isActive,
        createdAt: h.createdAt,
        rooms: count(roomCounts, h.id),
        bookings: count(bookingCounts, h.id),
        inHouse: count(inHouse, h.id),
        owners: h.restaurantUsers.map((u) => ({ name: u.user.name, email: u.user.email, phone: u.user.phone })),
        status: p.status,
        validTill: p.validTill,
        plan: p.plan,
      };
    });

    return NextResponse.json({ success: true, data: { hotels: data, plans } });
  } catch (error) {
    console.error("Admin hotels error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
