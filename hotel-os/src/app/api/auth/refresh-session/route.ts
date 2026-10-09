import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { BASE_PATH } from "@/lib/base-path";

// Session mein restaurant nahi hai (purana login) — DB se bhar ke dashboard pe wapas
// Server Component cookie nahi likh sakta, isliye ye kaam route handler karta hai
export async function GET(request: Request) {
  const session = await getSession();
  const url = new URL(request.url);
  if (!session.userId) return NextResponse.redirect(new URL(`${BASE_PATH}/login`, url));

  const membership = await db.restaurantUser.findFirst({
    where: { userId: session.userId, isActive: true, restaurant: { businessType: PRODUCT } },
    include: { restaurant: { select: { id: true, name: true } } },
  });

  if (!membership) return NextResponse.redirect(new URL(`${BASE_PATH}/dashboard/setup`, url));

  session.restaurantId = membership.restaurant.id;
  session.restaurantName = membership.restaurant.name;
  session.role = membership.role;
  await session.save();
  return NextResponse.redirect(new URL(`${BASE_PATH}/dashboard`, url));
}
