import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError, getOutlet } from "@/lib/api";

// GET — Staff "New Order" screen ke liye: tables (kaunsi occupied) + poora available menu
export async function GET() {
  try {
    const auth = await requireAuth("takeorder");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const outlet = await getOutlet(ctx.restaurantId, ctx.outletId);
    if (!outlet) return jsonError("No outlet found", 404);

    const now = Date.now();
    const [areas, activeSessions, categories, restaurant, bookings] = await Promise.all([
      db.diningArea.findMany({
        where: { outletId: outlet.id, isActive: true },
        include: { tables: { where: { isActive: true }, orderBy: { label: "asc" }, select: { id: true, label: true } } },
        orderBy: { sortOrder: "asc" },
      }),
      db.diningSession.findMany({
        where: { outletId: outlet.id, status: "ACTIVE" },
        select: { tableId: true, startedAt: true },
      }),
      db.menuCategory.findMany({
        where: { outletId: outlet.id, isActive: true },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          name: true,
          items: {
            where: { isAvailable: true },
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              name: true,
              basePrice: true,
              foodType: true,
              isBestseller: true,
              variants: {
                where: { isAvailable: true },
                orderBy: { sortOrder: "asc" },
                select: { id: true, name: true, price: true },
              },
              addons: {
                where: { isAvailable: true },
                orderBy: { sortOrder: "asc" },
                select: { id: true, name: true, price: true },
              },
            },
          },
        },
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { taxPercent: true, taxLabel: true, serviceChargePercent: true, name: true, address: true, city: true, phone: true, gstNumber: true } }),
      // Table pe aane wali booking — "Reserved 8:00 PM" (thodi der se aaye toh bhi 1 ghanta dikhe)
      db.reservation.findMany({
        where: {
          outletId: outlet.id,
          type: "RESERVATION",
          status: "BOOKED",
          tableId: { not: null },
          time: { gte: new Date(now - 3600_000), lte: new Date(now + 3 * 3600_000) },
        },
        orderBy: { time: "asc" },
        select: { tableId: true, name: true, time: true, partySize: true },
      }),
    ]);

    const occupied = new Map(activeSessions.map((s) => [s.tableId, s.startedAt]));

    return NextResponse.json({
      success: true,
      data: {
        taxPercent: Number(restaurant?.taxPercent) || 0,
        taxLabel: restaurant?.taxLabel || "GST",
        // Offline bill chhapne ke liye (net na ho tab bhi)
        outletId: outlet.id,
        reservations: bookings,
        serviceChargePercent: Number(restaurant?.serviceChargePercent) || 0,
        restaurant: {
          name: restaurant?.name ?? "",
          address: restaurant?.address ?? null,
          city: restaurant?.city ?? null,
          phone: restaurant?.phone ?? null,
          gstNumber: restaurant?.gstNumber ?? null,
        },
        areas: areas.map((a) => ({
          id: a.id,
          name: a.name,
          tables: a.tables.map((t) => ({ ...t, occupiedSince: occupied.get(t.id) ?? null })),
        })),
        categories: categories
          .filter((c) => c.items.length > 0)
          .map((c) => ({
            ...c,
            items: c.items.map((i) => ({
              ...i,
              basePrice: Number(i.basePrice),
              variants: i.variants.map((v) => ({ ...v, price: Number(v.price) })),
              addons: i.addons.map((a) => ({ ...a, price: Number(a.price) })),
            })),
          })),
      },
    });
  } catch (error) {
    console.error("POS data error:", error);
    return jsonError("Something went wrong", 500);
  }
}
