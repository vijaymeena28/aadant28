import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { cleanPhone, dayDate } from "@/lib/gym";

// Inquiry (lead) — kaun poochne aaya, kab follow-up, kya status. Conversion = JOINED / kul

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("inquiries");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const tab = new URL(request.url).searchParams.get("tab") || "open";
    const now = new Date();
    const endOfToday = new Date(new Date(now.getTime() + 5.5 * 3600000).setUTCHours(23, 59, 59, 999) - 5.5 * 3600000);

    const where =
      tab === "today" ? { status: { in: ["HOT", "WARM", "COLD"] }, followUpAt: { lte: endOfToday } }
      : tab === "open" ? { status: { in: ["HOT", "WARM", "COLD"] } }
      : tab === "joined" ? { status: "JOINED" }
      : tab === "lost" ? { status: "LOST" }
      : {};
    const [rows, groups] = await Promise.all([
      db.gymInquiry.findMany({
        where: { outletId: ctx.outletId, ...where },
        orderBy: tab === "today" || tab === "open" ? [{ followUpAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] : { createdAt: "desc" },
        take: 300,
        include: { followUps: { orderBy: { createdAt: "desc" }, take: 5 } },
      }),
      db.gymInquiry.groupBy({ by: ["status"], where: { outletId: ctx.outletId }, _count: true }),
    ]);
    const by = Object.fromEntries(groups.map((g) => [g.status, g._count]));
    const total = groups.reduce((s, g) => s + g._count, 0);
    const dueToday = await db.gymInquiry.count({
      where: { outletId: ctx.outletId, status: { in: ["HOT", "WARM", "COLD"] }, followUpAt: { lte: endOfToday } },
    });
    return NextResponse.json({
      success: true,
      data: { rows, stats: { total, joined: by.JOINED ?? 0, lost: by.LOST ?? 0, open: (by.HOT ?? 0) + (by.WARM ?? 0) + (by.COLD ?? 0), dueToday } },
    });
  } catch (error) {
    console.error("Gym inquiries GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(10).max(15),
  gender: z.string().max(10).nullable().optional(),
  interest: z.string().max(100).nullable().optional(),
  budget: z.string().max(50).nullable().optional(),
  source: z.string().max(20).optional(),
  status: z.enum(["HOT", "WARM", "COLD", "JOINED", "LOST"]).optional(),
  followUpAt: z.string().nullable().optional(),
  trialDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

function toData(d: Partial<z.infer<typeof fields>>) {
  const { followUpAt, trialDate, phone, ...rest } = d;
  return {
    ...rest,
    ...(phone !== undefined ? { phone: cleanPhone(phone) } : {}),
    ...(followUpAt !== undefined ? { followUpAt: followUpAt ? new Date(followUpAt) : null } : {}),
    ...(trialDate !== undefined ? { trialDate: trialDate ? dayDate(trialDate) : null } : {}),
  };
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("inquiries");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = fields.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please enter name and 10 digit phone", 400);
    const data = toData(parsed.data);
    const row = await db.gymInquiry.create({
      data: { ...data, name: parsed.data.name, phone: data.phone!, restaurantId: ctx.restaurantId, outletId: ctx.outletId, createdById: ctx.userId },
    });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Gym inquiries POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Badlo — ya follow-up note jodo (note + agli tareekh)
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("inquiries");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const body = await request.json();
    const parsed = fields.partial().extend({ id: z.string(), followUpNote: z.string().max(500).optional() }).safeParse(body);
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { id, followUpNote, ...rest } = parsed.data;
    const row = await db.gymInquiry.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true } });
    if (!row) return jsonError("Inquiry not found", 404);
    const session = await getSession();
    await db.$transaction([
      db.gymInquiry.update({ where: { id }, data: toData(rest) }),
      ...(followUpNote ? [db.gymFollowUp.create({ data: { inquiryId: id, note: followUpNote, byName: session.name || null } })] : []),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym inquiries PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    await db.gymInquiry.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym inquiries DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
