import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { dayDate, todayDate } from "@/lib/gym";
import { photoField } from "@/lib/gym-schemas";

// Body progress — weight, fat %, naap, photo (chhoti, data URL)
const measure = z.number().min(0).max(1000).nullable().optional();
const fields = z.object({
  memberId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  weight: measure,
  bodyFat: z.number().min(0).max(100).nullable().optional(),
  chest: measure,
  waist: measure,
  hips: measure,
  biceps: measure,
  thigh: measure,
  photo: photoField,
  note: z.string().max(300).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const parsed = fields.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please check the numbers", 400);
    const { memberId, date, ...rest } = parsed.data;
    const m = await db.gymMember.findFirst({ where: { id: memberId, outletId: auth.ctx.outletId }, select: { id: true } });
    if (!m) return jsonError("Member not found", 404);
    const row = await db.gymProgress.create({
      data: { ...rest, memberId, restaurantId: auth.ctx.restaurantId, date: date ? dayDate(date) : todayDate() },
    });
    return NextResponse.json({ success: true, data: { id: row.id } });
  } catch (error) {
    console.error("Gym progress POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("training");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    await db.gymProgress.deleteMany({ where: { id, restaurantId: auth.ctx.restaurantId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym progress DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
