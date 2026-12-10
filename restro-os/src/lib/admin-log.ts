import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";

// AADANT28 Admin (team) ne kya badla — audit_logs mein "ADMIN_..." action, kisne (userId), kab, kis network se.
// Plan diya / band kiya, coupon, trial code, plan ki keemat, website setting, sales team, QR order... sab.
// Record likhne mein dikkat ho toh bhi asli kaam na ruke. Password / secret kabhi details mein mat daalo.
export async function logAdmin(
  request: Request,
  adminId: string,
  action: string,
  entity: string,
  entityId: string | null,
  details?: Record<string, unknown>,
  restaurantId?: string | null
) {
  try {
    await db.auditLog.create({
      data: {
        userId: adminId,
        restaurantId: restaurantId ?? null,
        action: `ADMIN_${action}`,
        entity,
        entityId,
        details: details ? (JSON.parse(JSON.stringify(details)) as Prisma.InputJsonValue) : undefined,
        ipAddress: clientIp(request).slice(0, 64),
      },
    });
  } catch (error) {
    console.error("Admin log error:", error);
  }
}
