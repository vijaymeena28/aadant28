import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { addDays, dayDate, todayDate } from "@/lib/gym";
import { todayKey } from "@/lib/time";

// Kharcha — rent, bijli, salary, repair, supplements...
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("expenses");
    if (auth.error) return auth.error;
    const url = new URL(request.url);
    const from = url.searchParams.get("from") || `${todayKey().slice(0, 7)}-01`;
    const to = url.searchParams.get("to") || todayKey();
    const rows = await db.gymExpense.findMany({
      where: { outletId: auth.ctx.outletId, date: { gte: dayDate(from), lt: addDays(dayDate(to), 1) } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ success: true, data: { rows, from, to } });
  } catch (error) {
    console.error("Gym expenses GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("expenses");
    if (auth.error) return auth.error;
    const parsed = z
      .object({
        category: z.string().trim().min(1).max(40),
        amount: z.number().positive().max(100_000_000),
        method: z.enum(["CASH", "UPI", "CARD", "BANK"]).default("CASH"),
        note: z.string().max(200).nullable().optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .safeParse(await request.json());
    if (!parsed.success) return jsonError("Please enter category and amount", 400);
    const { date, ...rest } = parsed.data;
    const row = await db.gymExpense.create({
      data: { ...rest, date: date ? dayDate(date) : todayDate(), restaurantId: auth.ctx.restaurantId, outletId: auth.ctx.outletId, createdById: auth.ctx.userId },
    });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Gym expenses POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("expenses");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    await db.gymExpense.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym expenses DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
