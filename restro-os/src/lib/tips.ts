import { db } from "@/lib/db";

// Guest ka tip — seedha waiter ke (ya restaurant ke common) UPI pe. Paisa restaurant ke hisaab mein nahi aata.
export const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

// Khaali → null; galat → false
export function cleanUpi(v: unknown): string | null | false {
  const s = String(v ?? "").trim();
  if (!s) return null;
  return UPI_RE.test(s) ? s : false;
}

// Bill ki table pe order kisne liya — sabse zyada orders wala staff; uska UPI na ho toh restaurant ka common tip UPI
export async function tipTarget(restaurantId: string, sessionId: string) {
  const [first, restaurant] = await Promise.all([
    // Har order ki pehli entry — staff ne liya toh uska userId, guest ne QR se diya toh khaali
    db.orderStatusHistory.findMany({
      where: { fromStatus: null, changedBy: { not: null }, order: { sessionId, status: { not: "CANCELLED" } } },
      select: { changedBy: true },
    }),
    db.restaurant.findUnique({ where: { id: restaurantId }, select: { tipUpiId: true, name: true } }),
  ]);
  const counts = new Map<string, number>();
  for (const f of first) counts.set(f.changedBy!, (counts.get(f.changedBy!) ?? 0) + 1);
  const userIds = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);

  if (userIds.length) {
    const staff = await db.staffMember.findMany({
      where: { restaurantId, userId: { in: userIds }, isActive: true, upiId: { not: null } },
      select: { userId: true, name: true, upiId: true },
    });
    const best = userIds.map((id) => staff.find((s) => s.userId === id)).find(Boolean);
    if (best?.upiId) return { name: best.name.split(" ")[0], upiId: best.upiId, team: false };
  }
  if (restaurant?.tipUpiId) return { name: restaurant.name, upiId: restaurant.tipUpiId, team: true };
  return null;
}
