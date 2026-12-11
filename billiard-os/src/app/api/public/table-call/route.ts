import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { notifyRestaurant } from "@/lib/push";
import { afterResponse } from "@/lib/after-response";
import { CALL_LABEL, CALL_TYPES } from "@/lib/table-calls";

const RECENT_MS = 15 * 60_000;

async function findTable(tableQrId: string) {
  return db.table.findFirst({
    where: { qrCodeId: tableQrId, isActive: true, qrActive: true, outlet: { restaurant: { isActive: true } } },
    select: { id: true, label: true, outletId: true, outlet: { select: { restaurantId: true } } },
  });
}

// GET ?tableQrId= — is table ki pichhle 15 min ki calls (customer ko "Staff aa raha hai ✓" dikhane ke liye)
export async function GET(request: Request) {
  try {
    const tableQrId = new URL(request.url).searchParams.get("tableQrId") || "";
    const table = tableQrId ? await findTable(tableQrId) : null;
    if (!table) return NextResponse.json({ success: true, data: [] });
    const calls = await db.tableCall.findMany({
      where: { tableId: table.id, createdAt: { gte: new Date(Date.now() - RECENT_MS) } },
      orderBy: { createdAt: "desc" },
      select: { id: true, type: true, status: true, createdAt: true },
      take: 10,
    });
    return NextResponse.json({ success: true, data: calls });
  } catch (error) {
    console.error("Table call status error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({ tableQrId: z.string().min(1).max(100), type: z.enum(CALL_TYPES) });

// POST — customer ne button dabaya; usi type ki khuli call ho toh dobara nahi banti
export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`tcall:${clientIp(request)}`, 6, 60_000))) {
      return jsonError("Please wait a moment — staff has been notified.", 429);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const table = await findTable(parsed.data.tableQrId);
    if (!table) return jsonError("Table not found", 404);

    const existing = await db.tableCall.findFirst({
      where: { tableId: table.id, type: parsed.data.type, status: "OPEN", createdAt: { gte: new Date(Date.now() - RECENT_MS) } },
      select: { id: true },
    });
    if (existing) return NextResponse.json({ success: true, data: { id: existing.id, repeated: true } });

    const call = await db.tableCall.create({
      data: { restaurantId: table.outlet.restaurantId, outletId: table.outletId, tableId: table.id, type: parsed.data.type },
    });

    afterResponse(() =>
      notifyRestaurant(table.outlet.restaurantId, {
        title: `Table ${table.label} — ${CALL_LABEL[parsed.data.type]}`,
        body: "Tap to open AADANT28",
        url: "/billiard/dashboard/orders",
        tag: `call-${call.id}`,
      }, "orders", table.outletId).catch((err) => console.error("Table call push error:", err))
    );

    return NextResponse.json({ success: true, data: { id: call.id } });
  } catch (error) {
    console.error("Table call error:", error);
    return jsonError("Something went wrong", 500);
  }
}
