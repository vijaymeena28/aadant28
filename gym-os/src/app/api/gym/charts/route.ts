import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// Workout / diet chart. memberId khaali = template. assign = template ki copy member ko
const days = z.array(z.object({ title: z.string().max(80), items: z.array(z.string().max(200)).max(60) })).max(14);
const fields = z.object({
  kind: z.enum(["WORKOUT", "DIET"]),
  name: z.string().trim().min(1).max(80),
  days,
  memberId: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const memberId = new URL(request.url).searchParams.get("memberId");
    const rows = await db.gymChart.findMany({
      where: { outletId: auth.ctx.outletId, memberId: memberId || null },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ success: true, data: rows });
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
      const members = await db.gymMember.findMany({ where: { id: { in: p.data.memberIds }, outletId: ctx.outletId }, select: { id: true } });
      await db.gymChart.createMany({
        data: members.map((m) => ({ restaurantId: ctx.restaurantId, outletId: ctx.outletId, memberId: m.id, kind: t.kind, name: t.name, days: t.days ?? [] })),
      });
      return NextResponse.json({ success: true, data: { count: members.length } });
    }
    const parsed = fields.safeParse(body);
    if (!parsed.success) return jsonError("Please enter chart name and days", 400);
    if (parsed.data.memberId) {
      const m = await db.gymMember.findFirst({ where: { id: parsed.data.memberId, outletId: ctx.outletId }, select: { id: true } });
      if (!m) return jsonError("Member not found", 404);
    }
    const row = await db.gymChart.create({ data: { ...parsed.data, restaurantId: ctx.restaurantId, outletId: ctx.outletId } });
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
    await db.gymChart.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym charts DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
