import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import { ACTIVE_GAME_STATUSES } from "@/lib/game-calc";

// GET — Saare dining areas + tables lao
export async function GET() {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    // Restaurant ka outlet dhundho
    // Chuni hui branch
    const outlet = await db.outlet.findFirst({
      where: { id: ctx.outletId, restaurantId: ctx.restaurantId, isActive: true },
    });

    if (!outlet) {
      return NextResponse.json(
        { success: false, error: "No outlet found" },
        { status: 404 }
      );
    }

    // Saare dining areas with tables
    const diningAreas = await db.diningArea.findMany({
      where: { outletId: outlet.id, isActive: true },
      include: {
        tables: {
          where: { isActive: true },
          orderBy: { label: "asc" },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    // Floor view — kaunsi table busy hai, kab se, aur kitna bill chal raha hai
    const activeSessions = await db.diningSession.findMany({
      where: { outletId: outlet.id, status: "ACTIVE" },
      select: { id: true, tableId: true, startedAt: true },
    });
    const totals = activeSessions.length
      ? await db.order.groupBy({
          by: ["sessionId"],
          where: {
            sessionId: { in: activeSessions.map((s) => s.id) },
            status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] },
          },
          _sum: { total: true },
          _count: { _all: true },
        })
      : [];
    const totalBySession = new Map(totals.map((t) => [t.sessionId, t]));
    const live = new Map(
      activeSessions.map((s) => {
        const t = totalBySession.get(s.id);
        return [
          s.tableId,
          { occupiedSince: s.startedAt, runningTotal: Number(t?._sum.total ?? 0), orderCount: t?._count._all ?? 0 },
        ];
      })
    );

    return NextResponse.json({
      success: true,
      data: {
        outletId: outlet.id,
        diningAreas: diningAreas.map((a) => ({
          ...a,
          tables: a.tables.map((t) => ({ ...t, live: live.get(t.id) ?? null })),
        })),
      },
    });
  } catch (error) {
    console.error("Get tables error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// POST — Naya table banao
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json();
    const { diningAreaId, label } = body;

    if (!diningAreaId || !label) {
      return NextResponse.json(
        { success: false, error: "Please enter a dining area and table label" },
        { status: 400 }
      );
    }

    // Verify dining area belongs to this restaurant
    const diningArea = await db.diningArea.findFirst({
      where: { id: diningAreaId },
      include: { outlet: true },
    });

    if (!diningArea || diningArea.outlet.restaurantId !== ctx.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Invalid dining area" },
        { status: 403 }
      );
    }

    // Check duplicate label in same outlet
    const existing = await db.table.findFirst({
      where: { outletId: diningArea.outletId, label: label.trim() },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: `Table "${label}" already exists in this outlet` },
        { status: 409 }
      );
    }

    const table = await db.table.create({
      data: {
        outletId: diningArea.outletId,
        diningAreaId,
        label: label.trim(),
      },
    });

    return NextResponse.json({ success: true, data: table });
  } catch (error) {
    console.error("Create table error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// PATCH — Table rename / area change / QR on-off / naya QR
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { tableId, label, diningAreaId, qrActive, regenerateQr } = await request.json();

    const table = await db.table.findFirst({
      where: { id: tableId, isActive: true, outlet: { restaurantId: ctx.restaurantId } },
    });
    if (!table) {
      return NextResponse.json({ success: false, error: "Table not found" }, { status: 404 });
    }

    const data: { label?: string; diningAreaId?: string; qrActive?: boolean; qrCodeId?: string } = {};

    if (label !== undefined) {
      const newLabel = String(label).trim();
      if (!newLabel) {
        return NextResponse.json({ success: false, error: "Please enter a table label" }, { status: 400 });
      }
      const duplicate = await db.table.findFirst({
        where: { outletId: table.outletId, label: newLabel, id: { not: table.id } },
      });
      if (duplicate) {
        return NextResponse.json(
          { success: false, error: `Table "${newLabel}" already exists` },
          { status: 409 }
        );
      }
      data.label = newLabel;
    }

    if (diningAreaId !== undefined) {
      const area = await db.diningArea.findFirst({
        where: { id: diningAreaId, outletId: table.outletId, isActive: true },
      });
      if (!area) {
        return NextResponse.json({ success: false, error: "Invalid dining area" }, { status: 400 });
      }
      data.diningAreaId = area.id;
    }

    if (typeof qrActive === "boolean") data.qrActive = qrActive;

    // Purana QR leak ho gaya ho toh naya banao — purana turant band
    if (regenerateQr === true) data.qrCodeId = crypto.randomUUID();

    const updated = await db.table.update({ where: { id: table.id }, data });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update table error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// DELETE — Table hatao
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const tableId = new URL(request.url).searchParams.get("tableId");

    const table = await db.table.findFirst({
      where: { id: tableId || "", isActive: true, outlet: { restaurantId: ctx.restaurantId } },
      include: { sessions: { select: { status: true } }, gameSessions: { select: { status: true } } },
    });
    if (!table) {
      return NextResponse.json({ success: false, error: "Table not found" }, { status: 404 });
    }

    if (table.gameSessions.some((g) => ACTIVE_GAME_STATUSES.includes(g.status))) {
      return NextResponse.json(
        { success: false, error: "A game is running on this table. Please finish it first." },
        { status: 400 }
      );
    }

    if (table.sessions.some((s) => s.status === "ACTIVE")) {
      return NextResponse.json(
        { success: false, error: "This table is currently occupied. Please settle the bill first." },
        { status: 400 }
      );
    }

    // Game ki history (payments) bhi table se judi hai — tab bhi soft delete
    if (table.sessions.length === 0 && table.gameSessions.length === 0) {
      await db.table.delete({ where: { id: table.id } });
    } else {
      // Purane orders/bills is table se jude hain — soft delete, label free kar do
      await db.table.update({
        where: { id: table.id },
        data: {
          isActive: false,
          qrActive: false,
          label: `${table.label} (deleted ${table.id.slice(0, 6)})`,
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete table error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
