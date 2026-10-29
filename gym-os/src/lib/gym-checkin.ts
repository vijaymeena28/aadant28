import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { MEMBERSHIP_LITE, memberState, todayDate } from "@/lib/gym";

// Check-in — staff (manual) ya member (counter / gate QR). Din mein ek hi baar; dobara = "already".
// Expire member: allowExpired false ho toh entry nahi, "renew karo" wapas jaata hai.
export async function checkIn(memberId: string, source: "MANUAL" | "QR", allowExpired: boolean) {
  const member = await db.gymMember.findUnique({
    where: { id: memberId },
    select: { id: true, name: true, restaurantId: true, outletId: true, leftAt: true, memberships: { where: { status: "ACTIVE" }, select: MEMBERSHIP_LITE } },
  });
  if (!member) return { ok: false as const, reason: "NOT_FOUND" };
  const today = todayDate();
  const st = memberState(member, today);
  if (!allowExpired && st.status !== "ACTIVE") {
    return { ok: false as const, reason: st.status, daysLeft: st.daysLeft, dues: st.dues };
  }
  try {
    await db.$transaction([
      db.gymAttendance.create({
        data: { restaurantId: member.restaurantId, outletId: member.outletId, memberId, date: today, source },
      }),
      db.gymMember.update({ where: { id: memberId }, data: { lastVisitAt: new Date() } }),
    ]);
    return { ok: true as const, already: false, status: st.status, daysLeft: st.daysLeft, dues: st.dues, name: member.name };
  } catch (e) {
    // Aaj pehle hi lag chuki
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: true as const, already: true, status: st.status, daysLeft: st.daysLeft, dues: st.dues, name: member.name };
    }
    throw e;
  }
}
