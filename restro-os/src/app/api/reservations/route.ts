import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { afterResponse } from "@/lib/after-response";
import { sweepCheckouts } from "@/lib/site-checkout";
import { requireAuth, jsonError } from "@/lib/api";
import { todayKey } from "@/lib/time";
import { WEBSITE_REQUEST } from "@/lib/my-site-rules";

// Table booking (pehle se) aur waitlist (bheed mein line) — chuni hui branch ke liye.
// Restaurant ki website ke "Book a table" form se aayi request: status REQUESTED — staff Confirm kare toh BOOKED.

const DAY_MS = 86_400_000;
// Ek table pe do booking itne paas nahi (dono taraf)
const CLASH_MS = 90 * 60_000;

// "2026-10-23" (IST) → us din ki shuruaat / ant
function istDay(key: string) {
  const start = new Date(`${key}T00:00:00+05:30`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

const timeLabel = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

// GET ?date=YYYY-MM-DD — us din ki bookings + abhi ki waitlist + tables (dropdown)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reservations");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const param = new URL(request.url).searchParams.get("date");
    const key = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : todayKey();
    const { start, end } = istDay(key);
    const today = istDay(todayKey());

    // Website ki table booking jiska customer payment ke baad page band kar gaya — Razorpay se pooch ke booking bana do
    afterResponse(() => sweepCheckouts(ctx.restaurantId));

    const [reservations, requests, waitlist, areas, active, restaurant] = await Promise.all([
      db.reservation.findMany({
        where: { outletId: ctx.outletId, type: "RESERVATION", status: { not: WEBSITE_REQUEST }, time: { gte: start, lt: end } },
        orderBy: { time: "asc" },
      }),
      // Website se aayi request jinka jawab baaki hai — kisi bhi din ki (samay nikal gaya ho toh 3 ghante baad hat jaati hai)
      db.reservation.findMany({
        where: { outletId: ctx.outletId, type: "RESERVATION", status: WEBSITE_REQUEST, time: { gte: new Date(Date.now() - 3 * 3600_000) } },
        orderBy: { time: "asc" },
        take: 50,
      }),
      // Line mein abhi wale + aaj ke nipte hue (neeche halke)
      db.reservation.findMany({
        where: {
          outletId: ctx.outletId,
          type: "WAITLIST",
          // Kal ka bhula hua "Waiting" hamesha na atke — 12 ghante tak
          OR: [{ status: "WAITING", time: { gte: new Date(Date.now() - 12 * 3600_000) } }, { time: { gte: today.start } }],
        },
        orderBy: { time: "asc" },
        take: 200,
      }),
      db.diningArea.findMany({
        where: { outletId: ctx.outletId, isActive: true },
        orderBy: { sortOrder: "asc" },
        select: {
          name: true,
          tables: { where: { isActive: true, kind: "DINE_IN" }, orderBy: { label: "asc" }, select: { id: true, label: true } },
        },
      }),
      db.diningSession.findMany({ where: { outletId: ctx.outletId, status: "ACTIVE" }, select: { tableId: true } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true } }),
    ]);

    const busy = new Set(active.map((s) => s.tableId));
    return NextResponse.json({
      success: true,
      data: {
        date: key,
        // WhatsApp message mein
        restaurantName: restaurant?.name ?? "",
        reservations,
        requests,
        waitlist,
        tables: areas.flatMap((a) => a.tables.map((t) => ({ ...t, area: a.name, busy: busy.has(t.id) }))),
      },
    });
  } catch (error) {
    console.error("Reservations GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, "").slice(-10))
  .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), "Please enter a valid 10-digit mobile number")
  .optional();

const fields = {
  name: z.string().trim().min(1, "Please enter the customer's name").max(80),
  phone,
  partySize: z.number().int().min(1).max(100),
  tableId: z.string().min(1).max(100).nullable().optional(),
  note: z.string().trim().max(300).optional(),
};

const createSchema = z.object({
  type: z.enum(["RESERVATION", "WAITLIST"]),
  ...fields,
  time: z.string().datetime({ offset: true }).optional(),
  // Table pe paas mein doosri booking — staff ne dekh ke "phir bhi" kaha
  force: z.boolean().default(false),
});

async function checkTable(outletId: string, tableId: string | null | undefined) {
  if (!tableId) return null;
  return db.table.findFirst({ where: { id: tableId, outletId, isActive: true, kind: "DINE_IN" }, select: { id: true, label: true } });
}

// Isi table pe aage-peeche booking
async function clash(outletId: string, tableId: string, time: Date, exceptId?: string) {
  return db.reservation.findFirst({
    where: {
      outletId,
      tableId,
      type: "RESERVATION",
      status: "BOOKED",
      time: { gt: new Date(time.getTime() - CLASH_MS), lt: new Date(time.getTime() + CLASH_MS) },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
}

// POST — nayi booking / waitlist mein naam
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("reservations");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const d = parsed.data;

    let time = new Date();
    if (d.type === "RESERVATION") {
      if (!d.time) return jsonError("Please choose the date and time", 400);
      time = new Date(d.time);
      // Thodi purani bhi chalegi (walk-in ko abhi ka time likh diya), bahut purani nahi
      if (time.getTime() < Date.now() - 6 * 3600_000) return jsonError("This time has already passed", 400);
      if (time.getTime() > Date.now() + 365 * DAY_MS) return jsonError("Bookings can be made up to one year ahead", 400);
    }

    const table = d.type === "RESERVATION" ? await checkTable(ctx.outletId, d.tableId) : null;
    if (d.type === "RESERVATION" && d.tableId && !table) return jsonError("Table not found", 404);
    if (table && !d.force) {
      const c = await clash(ctx.outletId, table.id, time);
      if (c) {
        return NextResponse.json(
          { success: false, clash: true, error: `Table ${table.label} is already booked for ${c.name} at ${timeLabel(c.time)}` },
          { status: 409 }
        );
      }
    }

    const row = await db.reservation.create({
      data: {
        restaurantId: ctx.restaurantId,
        outletId: ctx.outletId,
        type: d.type,
        status: d.type === "RESERVATION" ? "BOOKED" : "WAITING",
        name: d.name,
        phone: d.phone || null,
        partySize: d.partySize,
        time,
        tableId: table?.id ?? null,
        note: d.note || null,
        createdBy: ctx.userId,
      },
    });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Reservations POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  // Bitha diya — table chuni (New Order wahi khulta hai)
  z.object({ action: z.literal("seat"), id: z.string().uuid(), tableId: z.string().min(1).max(100).nullable().optional() }),
  z.object({ action: z.enum(["cancel", "no_show", "left", "call", "undo", "confirm", "decline"]), id: z.string().uuid() }),
  z.object({
    action: z.literal("edit"),
    id: z.string().uuid(),
    ...fields,
    time: z.string().datetime({ offset: true }).optional(),
    force: z.boolean().default(false),
  }),
]);

// PATCH — status badlo / booking badlo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("reservations");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const d = parsed.data;

    const row = await db.reservation.findFirst({ where: { id: d.id, outletId: ctx.outletId } });
    if (!row) return jsonError("Booking not found", 404);
    const open = row.status === "BOOKED" || row.status === "WAITING";

    // Website ki request — sirf Confirm (booking ban jaati hai) ya Decline
    if (d.action === "confirm" || d.action === "decline") {
      if (row.status !== WEBSITE_REQUEST) return jsonError("This request has already been answered", 409);
      const data = await db.reservation.update({ where: { id: row.id }, data: { status: d.action === "confirm" ? "BOOKED" : "CANCELLED" } });
      return NextResponse.json({ success: true, data });
    }
    if (row.status === WEBSITE_REQUEST) return jsonError("Please confirm or decline this request first", 409);

    if (d.action === "undo") {
      // Galti se No-show / Cancel / Left / Seated — wapas khuli
      if (open) return NextResponse.json({ success: true, data: row });
      const data = await db.reservation.update({
        where: { id: row.id },
        data: { status: row.type === "RESERVATION" ? "BOOKED" : "WAITING", seatedAt: null },
      });
      return NextResponse.json({ success: true, data });
    }

    if (!open) return jsonError("This booking is already closed", 409);

    if (d.action === "call") {
      if (row.type !== "WAITLIST") return jsonError("Only waitlist entries can be called", 400);
      const data = await db.reservation.update({ where: { id: row.id }, data: { calledAt: new Date() } });
      return NextResponse.json({ success: true, data });
    }

    if (d.action === "seat") {
      const table = d.tableId ? await checkTable(ctx.outletId, d.tableId) : null;
      if (d.tableId && !table) return jsonError("Table not found", 404);
      const data = await db.reservation.update({
        where: { id: row.id },
        data: { status: "SEATED", seatedAt: new Date(), tableId: table?.id ?? row.tableId },
      });
      return NextResponse.json({ success: true, data });
    }

    if (d.action === "edit") {
      let time = row.time;
      if (row.type === "RESERVATION" && d.time) time = new Date(d.time);
      const table = row.type === "RESERVATION" ? await checkTable(ctx.outletId, d.tableId) : null;
      if (row.type === "RESERVATION" && d.tableId && !table) return jsonError("Table not found", 404);
      if (table && !d.force) {
        const c = await clash(ctx.outletId, table.id, time, row.id);
        if (c) {
          return NextResponse.json(
            { success: false, clash: true, error: `Table ${table.label} is already booked for ${c.name} at ${timeLabel(c.time)}` },
            { status: 409 }
          );
        }
      }
      const data = await db.reservation.update({
        where: { id: row.id },
        data: { name: d.name, phone: d.phone || null, partySize: d.partySize, note: d.note || null, time, tableId: table?.id ?? null },
      });
      return NextResponse.json({ success: true, data });
    }

    const next = { cancel: "CANCELLED", no_show: "NO_SHOW", left: "LEFT" }[d.action];
    if ((d.action === "left") !== (row.type === "WAITLIST")) return jsonError("This action does not apply here", 400);
    const data = await db.reservation.update({ where: { id: row.id }, data: { status: next } });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Reservations PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
