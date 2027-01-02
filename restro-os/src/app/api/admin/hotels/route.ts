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
          advancedBilling: true,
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
        advancedBilling: h.advancedBilling,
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

    // Team ka demo hotel list mein nahi hai — par "Advanced billing" pehle usi par try hota hai
    const demoHotel = await db.restaurant.findFirst({ where: { businessType: "HOTEL", id: { in: demoIds } }, select: { id: true, name: true, advancedBilling: true } });

    return NextResponse.json({ success: true, data: { hotels: data, plans, demoHotel } });
  } catch (error) {
    console.error("Admin hotels error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// Hotel ka "Advanced billing" chalu / band (tariff + plan alag, amenities, SAC summary, B2B bill) — sirf admin
export async function PATCH(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id || typeof body?.advancedBilling !== "boolean") return NextResponse.json({ success: false, error: "Invalid details" }, { status: 400 });

    const { count } = await db.restaurant.updateMany({ where: { id, businessType: "HOTEL" }, data: { advancedBilling: body.advancedBilling } });
    if (!count) return NextResponse.json({ success: false, error: "Hotel not found" }, { status: 404 });
    await db.auditLog.create({
      data: { userId: auth.admin.id, restaurantId: id, action: body.advancedBilling ? "ADMIN_ADVANCED_BILLING_ON" : "ADMIN_ADVANCED_BILLING_OFF", entity: "Restaurant", entityId: id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin hotel advanced billing error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
