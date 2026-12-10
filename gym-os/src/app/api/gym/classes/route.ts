import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { addDays, dayDate, todayDate } from "@/lib/gym";

// Batches — Zumba / Yoga / CrossFit. Member portal se slot book hota hai; yahan staff dekhe kaun aa raha hai
// Edit (PATCH) mein sirf bheje gaye khaane badlein — isliye base mein default nahi (zod 4 .partial() ke andar bhi default bhar deta hai); default sirf naya banate waqt
const base = z.object({
  name: z.string().trim().min(1).max(60),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationMin: z.number().int().min(10).max(600),
  capacity: z.number().int().min(1).max(500),
  trainerName: z.string().max(60).nullable().optional(),
  isActive: z.boolean(),
});
const fields = base.extend({
  durationMin: base.shape.durationMin.default(60),
  capacity: base.shape.capacity.default(20),
  isActive: base.shape.isActive.default(true),
});

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("classes");
    if (auth.error) return auth.error;
    const d = new URL(request.url).searchParams.get("date");
    const date = d ? dayDate(d) : todayDate();
    const classes = await db.gymClass.findMany({
      where: { outletId: auth.ctx.outletId },
      orderBy: [{ isActive: "desc" }, { startTime: "asc" }],
      include: { bookings: { where: { date: { gte: date, lt: addDays(date, 1) } } } },
    });
    const memberIds = [...new Set(classes.flatMap((c) => c.bookings.map((b) => b.memberId)))];
    const members = memberIds.length
      ? await db.gymMember.findMany({ where: { id: { in: memberIds } }, select: { id: true, name: true, memberNo: true, phone: true } })
      : [];
    return NextResponse.json({ success: true, data: { classes, members: Object.fromEntries(members.map((m) => [m.id, m])) } });
  } catch (error) {
    console.error("Gym classes GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const parsed = fields.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please fill name, days and time", 400);
    const row = await db.gymClass.create({ data: { ...parsed.data, restaurantId: auth.ctx.restaurantId, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Gym classes POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const parsed = base.partial().extend({ id: z.string() }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { id, ...rest } = parsed.data;
    await db.gymClass.updateMany({ where: { id, outletId: auth.ctx.outletId }, data: rest });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym classes PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    await db.gymClass.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym classes DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
