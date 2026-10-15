import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";

const PAGE_SIZE = 50;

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
    });
  } catch (error) {
    console.error("Get customers error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
