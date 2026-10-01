import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { generateTrialCode, parseAllowedList } from "@/lib/trial";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// GET — Saare trial codes + allowed list + kisne use kiya
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const [codes, plans] = await Promise.all([
      db.trialCode.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
        include: {
          plan: { select: { displayName: true } },
          allowed: { orderBy: { createdAt: "asc" }, select: { id: true, value: true } },
          redemptions: { orderBy: { createdAt: "desc" }, select: { userId: true, createdAt: true } },
        },
      }),
      db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, displayName: true } }),
    ]);

    // Redeem karne walon ke naam/email ek query mein
    const userIds = Array.from(new Set(codes.flatMap((c) => c.redemptions.map((r) => r.userId))));
    const users = userIds.length
      ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return NextResponse.json({
      success: true,
      data: {
        plans,
        codes: codes.map((c) => ({
          id: c.id,
          code: c.code,
          planName: c.plan.displayName,
          days: c.days,
          expiresAt: c.expiresAt,
          isActive: c.isActive,
          note: c.note,
          createdAt: c.createdAt,
          usedCount: c.usedCount,
          allowed: c.allowed,
          redemptions: c.redemptions.map((r) => ({
            name: userMap.get(r.userId)?.name ?? "—",
            email: userMap.get(r.userId)?.email ?? "—",
            at: r.createdAt,
          })),
        })),
      },
    });
  } catch (error) {
    console.error("Admin trial codes error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    planId: z.string().min(1),
    days: z.number().int().min(1).max(90).default(7),
    // Code kab tak chalega (din) — khaali = hamesha
    validForDays: z.number().int().min(1).max(365).optional(),
    note: z.string().trim().max(200).optional(),
    allowed: z.string().max(20000).default(""),
  }),
  z.object({ action: z.literal("addAllowed"), codeId: z.string().min(1), allowed: z.string().min(1).max(20000) }),
  z.object({ action: z.literal("removeAllowed"), codeId: z.string().min(1), allowedId: z.string().min(1) }),
  z.object({ action: z.literal("setActive"), codeId: z.string().min(1), isActive: z.boolean() }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const body = parsed.data;

    if (body.action === "create" || body.action === "addAllowed") {
      const { valid, invalid } = parseAllowedList(body.allowed);
      if (invalid.length) {
        return jsonError(`Not a valid email or 10-digit mobile: ${invalid.slice(0, 5).join(", ")}`, 400);
      }

      if (body.action === "addAllowed") {
        if (!valid.length) return jsonError("Enter at least one email or mobile number", 400);
        const code = await db.trialCode.findUnique({ where: { id: body.codeId } });
        if (!code) return jsonError("Code not found", 404);
        await db.trialCodeAllowed.createMany({
          data: valid.map((value) => ({ codeId: code.id, value })),
          skipDuplicates: true,
        });
        return NextResponse.json({ success: true });
      }

      const plan = await db.plan.findUnique({ where: { id: body.planId } });
      if (!plan) return jsonError("Plan not found", 404);
      const expiresAt = body.validForDays ? new Date(Date.now() + body.validForDays * 86400000) : null;

      // Random code — takra jaaye (bahut rare) toh dobara try
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const created = await db.trialCode.create({
            data: {
              code: generateTrialCode(),
              planId: plan.id,
              days: body.days,
              expiresAt,
              note: body.note || null,
              createdBy: auth.admin.email,
              allowed: { create: valid.map((value) => ({ value })) },
            },
          });
          return NextResponse.json({ success: true, data: { id: created.id, code: created.code } });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue;
          throw err;
        }
      }
      return jsonError("Could not generate a unique code. Please try again.", 500);
    }

    if (body.action === "removeAllowed") {
      await db.trialCodeAllowed.deleteMany({ where: { id: body.allowedId, codeId: body.codeId } });
      return NextResponse.json({ success: true });
    }

    const updated = await db.trialCode.updateMany({ where: { id: body.codeId }, data: { isActive: body.isActive } });
    if (updated.count === 0) return jsonError("Code not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin trial code action error:", error);
    return jsonError("Something went wrong", 500);
  }
}
