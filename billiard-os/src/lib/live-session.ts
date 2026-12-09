import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";

// Session + user ki taaza jaanch: password badla (sessionVersion) ya account band hua toh purana login yahin khatam.
// Sirf API routes mein (cookie hatani padti hai) — requireAuth wale routes ye pehle se karte hain.
export async function getLiveSession() {
  const session = await getSession();
  if (session.userId) {
    const u = await db.user.findUnique({ where: { id: session.userId }, select: { sessionVersion: true, isActive: true } });
    if (!u || !u.isActive || !sessionIsCurrent(session, u)) session.destroy();
  }
  return session;
}
