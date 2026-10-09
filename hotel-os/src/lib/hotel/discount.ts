import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// Discount / kam rate — owner aur jinhe owner ne Staff page pe ijazat di, wo seedha de sakte hain (aur doosron ka manzoor kar sakte hain).
// Baaki staff ka discount pehle manzoori ke liye (DiscountRequest).

type Who = { role: string; userId: string; restaurantId: string };
type Tx = Prisma.TransactionClient | typeof db;

export async function canGiveDiscount(who: Who, tx: Tx = db) {
  if (who.role === "OWNER") return true;
  const p = await tx.hotelStaffPermission.findUnique({
    where: { restaurantId_userId: { restaurantId: who.restaurantId, userId: who.userId } },
    select: { canDiscount: true },
  });
  return !!p?.canDiscount;
}

// Manzoori ke liye bhejo — usi booking ka purana pending (same kind) hata ke naya
export async function askDiscount(
  tx: Prisma.TransactionClient,
  who: Who & { outletId: string },
  bookingId: string,
  kind: "DISCOUNT" | "RATE",
  amount: number,
  oldRate?: number,
  reason?: string | null
) {
  await tx.discountRequest.deleteMany({ where: { bookingId, kind, status: "PENDING" } });
  await tx.discountRequest.create({
    data: {
      restaurantId: who.restaurantId,
      outletId: who.outletId,
      bookingId,
      kind,
      amount,
      oldRate: oldRate ?? null,
      reason: reason || null,
      requestedById: who.userId,
    },
  });
}
