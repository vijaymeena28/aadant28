import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { clientIp } from "@/lib/rate-limit";

const PAGE_SIZE = 50;
const CAN_DELETE = ["OWNER", "MANAGER"];

// GET — Customers, 50-50 ke page mein (latest visit pehle)
//       ?q=... naam/phone se search, ?cursor=<last id> agla page
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("customers");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().slice(0, 50);
    const cursor = searchParams.get("cursor");

    const where: Prisma.CustomerWhereInput = { restaurantId: ctx.restaurantId };
    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      db.customer.findMany({
        where,
        select: { id: true, name: true, phone: true, totalOrders: true, totalSpend: true, lastVisit: true },
        orderBy: [{ lastVisit: "desc" }, { id: "desc" }],
        take: PAGE_SIZE + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      db.customer.count({ where }),
    ]);

    const hasMore = rows.length > PAGE_SIZE;
    const data = hasMore ? rows.slice(0, PAGE_SIZE) : rows;

    return NextResponse.json({
      success: true,
      data,
      total,
      nextCursor: hasMore ? data[data.length - 1].id : null,
      // DPDP — grahak ka data hatana: sirf owner / manager
      canDelete: CAN_DELETE.includes(ctx.role),
    });
  } catch (error) {
    console.error("Get customers error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// DELETE ?id= — DPDP: grahak ne apna data hatane ko kaha. Sirf owner / manager.
// Hatta hai: grahak (naam, phone, email), uska loyalty card, usi phone ke reservation, delivery ka pata; purane order /
// table session se uska link. Rehta hai: ban chuke bill (GST ka record) — unpe naam / phone jaisa chhapa tha waisa hi.
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("customers");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!CAN_DELETE.includes(ctx.role)) return jsonError("Only the owner or manager can delete a customer", 403);

    const id = new URL(request.url).searchParams.get("id") || "";
    const customer = await db.customer.findFirst({ where: { id, restaurantId: ctx.restaurantId }, select: { id: true, phone: true } });
    if (!customer) return jsonError("Customer not found", 404);
    // Khula bill — pehle settle (warna chalta bill bina grahak ke reh jaata)
    const open = await db.diningSession.findFirst({
      where: { customerId: customer.id, restaurantId: ctx.restaurantId, status: "ACTIVE" },
      select: { id: true },
    });
    if (open) return jsonError("This customer has an open bill. Please settle it first.", 409);

    await db.$transaction(async (tx) => {
      await tx.diningSession.updateMany({
        where: { customerId: customer.id, restaurantId: ctx.restaurantId, NOT: { deliveryAddress: null } },
        data: { deliveryAddress: null },
      });
      if (customer.phone) await tx.reservation.deleteMany({ where: { restaurantId: ctx.restaurantId, phone: customer.phone } });
      // Loyalty card saath mein hatta hai; order / session ka customerId khaali ho jaata hai (database ka niyam)
      await tx.customer.delete({ where: { id: customer.id } });
      // Kisne, kab hataya — naam / phone record mein nahi
      await tx.auditLog.create({
        data: {
          userId: ctx.userId,
          restaurantId: ctx.restaurantId,
          action: "CUSTOMER_DATA_DELETE",
          entity: "Customer",
          entityId: customer.id,
          ipAddress: clientIp(request).slice(0, 64),
        },
      });
    });
    return NextResponse.json({ success: true, data: { message: "Customer deleted" } });
  } catch (error) {
    console.error("Delete customer error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
