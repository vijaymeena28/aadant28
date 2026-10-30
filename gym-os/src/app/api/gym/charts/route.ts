import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { canSeeMember, requireAuth, jsonError, type AuthContext } from "@/lib/api";
import { canAccess } from "@/lib/permissions";

// Workout / diet chart. memberId khaali = template. assign = template ki copy member ko.
// Templates sab dekh / de sakte hain; badal / hata sirf banane wala (owner / manager sab). Trainer sirf apne clients ko.

// Is chart ko badal sakta hai?
async function canEditChart(ctx: AuthContext, c: { memberId: string | null; createdById: string | null }) {
  if (canAccess(ctx.role, "settings", ctx.access)) return true;
  if (c.memberId) return canSeeMember(ctx, c.memberId);
  return c.createdById === ctx.userId;
}
const days = z.array(z.object({ title: z.string().max(80), items: z.array(z.string().max(200)).max(60) })).max(14);
const fields = z.object({
  // TIPS = health tips (Fitness Corner)
  kind: z.enum(["WORKOUT", "DIET", "TIPS"]),
  name: z.string().trim().min(1).max(80),
  days,
  memberId: z.string().nullable().optional(),
  // Fitness Corner (QR / join page pe sabko) — sirf owner / manager
  isPublic: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const memberId = new URL(request.url).searchParams.get("memberId");
    if (memberId && !(await canSeeMember(ctx, memberId))) return jsonError("Member not found", 404);
    const rows = await db.gymChart.findMany({
      where: { outletId: ctx.outletId, memberId: memberId || null },
      orderBy: { updatedAt: "desc" },
    });
    // "Made by" — banane wale ka naam; mine = isne banaya (badal sakta hai)
    const ids = [...new Set(rows.map((r) => r.createdById).filter(Boolean))] as string[];
    const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
    const all = canAccess(ctx.role, "settings", ctx.access);
    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({ ...r, madeBy: users.find((u) => u.id === r.createdById)?.name ?? null, mine: all || r.createdById === ctx.userId, canPublish: all })),
    });
  } catch (error) {
    console.error("Gym charts GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const body = await request.json();
    // Template member ko do
    if (body?.assign) {
      const p = z.object({ templateId: z.string(), memberIds: z.array(z.string()).min(1).max(500) }).safeParse(body.assign);
      if (!p.success) return jsonError("Invalid request", 400);
      const t = await db.gymChart.findFirst({ where: { id: p.data.templateId, outletId: ctx.outletId, memberId: null } });
      if (!t) return jsonError("Template not found", 404);
      const found = await db.gymMember.findMany({ where: { id: { in: p.data.memberIds }, outletId: ctx.outletId }, select: { id: true } });
      // Trainer — sirf apne clients ko
      const members = [];
      for (const m of found) if (await canSeeMember(ctx, m.id)) members.push(m);
      if (!members.length) return jsonError("Member not found", 404);
      await db.gymChart.createMany({
        data: members.map((m) => ({ restaurantId: ctx.restaurantId, outletId: ctx.outletId, memberId: m.id, kind: t.kind, name: t.name, days: t.days ?? [], createdById: ctx.userId })),
      });
      return NextResponse.json({ success: true, data: { count: members.length } });
    }
    const parsed = fields.safeParse(body);
    if (!parsed.success) return jsonError("Please enter chart name and days", 400);
    if (parsed.data.memberId && !(await canSeeMember(ctx, parsed.data.memberId))) return jsonError("Member not found", 404);
    // Sabko dikhana sirf owner / manager; member ka chart kabhi public nahi
    const isPublic = !!parsed.data.isPublic && !parsed.data.memberId && canAccess(ctx.role, "settings", ctx.access);
    const row = await db.gymChart.create({ data: { ...parsed.data, isPublic, restaurantId: ctx.restaurantId, outletId: ctx.outletId, createdById: ctx.userId } });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Gym charts POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const parsed = fields.omit({ memberId: true }).partial().extend({ id: z.string() }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { id, ...rest } = parsed.data;
    const c = await db.gymChart.findFirst({ where: { id, outletId: auth.ctx.outletId }, select: { memberId: true, createdById: true } });
    if (!c) return jsonError("Chart not found", 404);
    if (!(await canEditChart(auth.ctx, c))) return jsonError("Only the trainer who made this template can change it", 403);
    if (rest.isPublic !== undefined && (c.memberId || !canAccess(auth.ctx.role, "settings", auth.ctx.access))) {
      return jsonError("Only the owner / manager can put it in the Fitness Corner", 403);
    }
    await db.gymChart.updateMany({ where: { id, outletId: auth.ctx.outletId }, data: rest });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym charts PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    const c = await db.gymChart.findFirst({ where: { id, outletId: auth.ctx.outletId }, select: { memberId: true, createdById: true } });
    if (c && !(await canEditChart(auth.ctx, c))) return jsonError("Only the trainer who made this template can remove it", 403);
    await db.gymChart.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym charts DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
