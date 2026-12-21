import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { INVITE_HOURS, inviteTokenHash, newInviteToken } from "@/lib/sales";
import { nameSchema, partnerTypeSchema, phoneSchema } from "../schemas";

const createSchema = z.object({ type: partnerTypeSchema, name: nameSchema, phone: phoneSchema });

// Join link banao — naam + mobile + type. Link ek baar chalta hai, 24 ghante; token sirf abhi dikhta hai (database mein hash).
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const d = parsed.data;

    if (await db.salesAgent.findFirst({ where: { user: { phone: d.phone } }, select: { id: true } })) {
      return jsonError("This mobile number is already in the sales team.", 400);
    }
    if (await db.salesInvite.findFirst({ where: { phone: d.phone, status: "SUBMITTED" }, select: { id: true } })) {
      return jsonError("This mobile number has already sent the form. Please see Requests below.", 400);
    }

    const token = newInviteToken();
    const expiresAt = new Date(Date.now() + INVITE_HOURS * 3600_000);
    const [, invite] = await db.$transaction([
      // Isi number ka purana link band — hamesha sirf naya link chale
      db.salesInvite.updateMany({ where: { phone: d.phone, status: "SENT" }, data: { status: "CANCELLED" } }),
      db.salesInvite.create({
        data: { tokenHash: inviteTokenHash(token), type: d.type, name: d.name, phone: d.phone, expiresAt, createdBy: auth.admin.email },
      }),
    ]);
    await logAdmin(request, auth.admin.id, "SALES_INVITE_CREATE", "SalesInvite", invite.id, { name: d.name, phone: d.phone, type: d.type });
    return NextResponse.json({ success: true, data: { id: invite.id, token, name: d.name, phone: d.phone, type: d.type, expiresAt } });
  } catch (error) {
    console.error("Sales join link create failed:", error);
    return jsonError("Could not make the join link", 500);
  }
}
