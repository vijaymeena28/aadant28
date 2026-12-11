import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { requestAccountDeletion } from "@/lib/account-delete";

// DPDP — Settings → "Delete my account" (sirf owner). Password + "DELETE" likhna zaroori. lib/account-delete.ts
const schema = z.object({
  password: z.string().min(1, "Please enter your password").max(200),
  confirm: z.literal("DELETE", { message: "Please type DELETE to confirm" }),
});

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId) return jsonError("Not logged in", 401);
    const user = await db.user.findUnique({ where: { id: session.userId }, select: { sessionVersion: true } });
    if (!user || !sessionIsCurrent(session, user)) return jsonError("Please log in again", 401);
    if (session.role !== "OWNER") return jsonError("Only the owner can delete the account", 403);
    // Password andaze se na toda jaaye
    if (!(await rateLimit(`account-delete:${session.userId}`, 5, 60 * 60_000))) {
      return jsonError("Too many tries. Please try again in an hour.", 429);
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please try again", 400);

    const r = await requestAccountDeletion(session.userId, parsed.data.password, clientIp(request));
    if (!r.ok) return jsonError(r.error, r.status);
    session.destroy();
    return NextResponse.json({ success: true, data: { purgeAfter: r.purgeAfter } });
  } catch (error) {
    console.error("Account delete error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
