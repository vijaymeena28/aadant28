import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { addDays, dayDate, todayDate } from "@/lib/gym";
import { checkIn } from "@/lib/gym-checkin";

// Hazri — ek din ki list + peak hours (pichhle 30 din, kis ghante zyada log aate hain)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("attendance");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const d = new URL(request.url).searchParams.get("date");
    const date = d ? dayDate(d) : todayDate();

    const [rows, recent] = await Promise.all([
      db.gymAttendance.findMany({
        where: { outletId: ctx.outletId, date },
        orderBy: { checkInAt: "desc" },
        include: { member: { select: { id: true, name: true, memberNo: true, phone: true } } },
      }),
      db.gymAttendance.findMany({
        where: { outletId: ctx.outletId, date: { gte: addDays(todayDate(), -30) } },
        select: { checkInAt: true },
      }),
    ]);
    const hours = Array(24).fill(0) as number[];
    for (const r of recent) hours[new Date(r.checkInAt.getTime() + 5.5 * 3600000).getUTCHours()]++;
    return NextResponse.json({ success: true, data: { rows, hours, last30: recent.length } });
  } catch (error) {
    console.error("Gym attendance GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Staff ne check-in kiya (member number / phone / list se) — expire ho toh bhi lagta hai, warning ke saath
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("attendance");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = z.object({ memberId: z.string().optional(), query: z.string().optional() }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    let memberId = parsed.data.memberId;
    if (!memberId && parsed.data.query) {
      const q = parsed.data.query.trim();
      const digits = q.replace(/\D/g, "");
      const m = await db.gymMember.findFirst({
        where: {
          outletId: ctx.outletId,
          leftAt: null,
          OR: [
            ...(digits.length >= 10 ? [{ phone: digits.slice(-10) }] : []),
            ...(digits && digits.length < 7 ? [{ memberNo: Number(digits) }] : []),
          ],
        },
        select: { id: true },
      });
      memberId = m?.id;
    }
    if (!memberId) return jsonError("Member not found — check the number / phone", 404);
    const owned = await db.gymMember.findFirst({ where: { id: memberId, outletId: ctx.outletId }, select: { id: true } });
    if (!owned) return jsonError("Member not found", 404);
    const r = await checkIn(memberId, "MANUAL", true);
    return NextResponse.json({ success: true, data: r });
  } catch (error) {
    console.error("Gym attendance POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Check-out / galat entry hatao
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("attendance");
    if (auth.error) return auth.error;
    const parsed = z.object({ id: z.string(), action: z.enum(["out", "delete"]) }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { id, action } = parsed.data;
    if (action === "delete") await db.gymAttendance.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    else await db.gymAttendance.updateMany({ where: { id, outletId: auth.ctx.outletId }, data: { checkOutAt: new Date() } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym attendance PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
