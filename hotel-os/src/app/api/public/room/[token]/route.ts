import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { restaurantHasAccess } from "@/lib/subscription";
import { computeBill, dateKey, today } from "@/lib/hotel";
import { extrasTaxLines, readTax } from "@/lib/hotel/tax";
import { resolveEntry } from "@/lib/hotel/requests";
import { makePass, readPass } from "@/lib/hotel/guest-pass";
import { STAFF_TYPES, type ServiceLine } from "@/lib/hotel/services";
import { getPaySettings, payOptions, upiInfo } from "@/lib/hotel/pay";
import { notifyHotel } from "@/lib/push";

// Room ka QR — guest ruka ho toh Room page (bina login). Pehchaan: booking wale mobile ke aakhri 4 ank.
type Params = { params: Promise<{ token: string }> };

async function context(token: string) {
  const entry = await resolveEntry(token);
  if (!entry?.room || !(await restaurantHasAccess(entry.outlet.restaurantId))) return null;
  const stay = await db.booking.findFirst({
    where: { roomId: entry.room.id, status: "CHECKED_IN" },
    include: { guest: { select: { name: true, phone: true } }, charges: { orderBy: { createdAt: "asc" } }, payments: { select: { amount: true } } },
  });
  return { entry, room: entry.room, stay };
}

export async function GET(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const c = await context(token);
    if (!c) return jsonError("This QR is not active. Please ask the reception.", 404);
    const { entry, room, stay } = c;
    const h = entry.outlet.restaurant;
    const base = { hotel: { name: h.name, logo: h.logo }, roomNumber: room.number, occupied: !!stay };
    if (!stay) return NextResponse.json({ success: true, data: { ...base, verified: false } });

    const pass = new URL(request.url).searchParams.get("pass");
    if (readPass(pass, room.id) !== stay.id) return NextResponse.json({ success: true, data: { ...base, verified: false } });

    const pay = await getPaySettings(entry.outlet.restaurantId);
    const [info, items, menu, requests] = await Promise.all([
      db.guestInfo.findUnique({ where: { outletId: entry.outlet.id } }),
      db.serviceItem.findMany({
        where: { outletId: entry.outlet.id, kind: "FREE", isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, name: true, maxQty: true },
      }),
      // Hotel ke restaurant ka menu (Menu page) — sirf chalu category / item / variant / add-on
      db.menuCategory.findMany({
        where: { outletId: entry.outlet.id, isActive: true },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          name: true,
          items: {
            where: { isAvailable: true },
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              name: true,
              description: true,
              basePrice: true,
              image: true,
              foodType: true,
              isBestseller: true,
              spiceLevel: true,
              variants: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, price: true } },
              addons: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, price: true } },
            },
          },
        },
      }),
      db.serviceRequest.findMany({
        where: { bookingId: stay.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, kind: true, items: true, staffType: true, message: true, status: true, total: true, createdAt: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        ...base,
        verified: true,
        guestName: stay.guest.name.split(" ")[0],
        checkOut: dateKey(stay.checkOut),
        checkOutTime: h.checkOutTime,
        info: {
          wifiName: info?.wifiName ?? null,
          wifiPassword: info?.wifiPassword ?? null,
          whatsappNumber: info?.whatsappNumber ?? null,
          receptionPhone: info?.receptionPhone || entry.outlet.phone || h.phone || null,
          reviewUrl: info?.reviewUrl ?? null,
          infoText: info?.infoText ?? null,
          emergency: Array.isArray(info?.emergency) ? info.emergency : [],
        },
        freeItems: items,
        menu: menu
          .filter((c) => c.items.length > 0)
          .map((c) => ({
            id: c.id,
            name: c.name,
            items: c.items.map((i) => ({
              id: i.id,
              name: i.name,
              description: i.description,
              price: Number(i.basePrice),
              image: i.image,
              foodType: i.foodType,
              isBestseller: i.isBestseller,
              spiceLevel: i.spiceLevel,
              variants: i.variants.map((v) => ({ id: v.id, name: v.name, price: Number(v.price) })),
              addons: i.addons.map((a) => ({ id: a.id, name: a.name, price: Number(a.price) })),
            })),
          })),
        // Ab tak ka bill — aaj tak ki raatein (check-out pe final)
        bill: await (async () => {
          const end = stay.checkOut > today() ? stay.checkOut : today();
          const b = computeBill(stay, readTax(h), end);
          const xt = extrasTaxLines(b);
          return {
            upi: b.due > 0.5 && pay && payOptions(pay).upi ? await upiInfo(pay, b.due, `Room ${room.number}`, h.name) : null,
            nights: b.nights,
            perNight: b.perNight,
            roomCharges: b.roomCharges,
            mealCharges: b.mealCharges,
            discount: b.discount,
            servicePercent: b.servicePercent,
            roomService: b.roomService,
            taxPercent: b.taxPercent,
            taxAmount: b.taxAmount,
            roomTotal: b.roomTotal,
            extras: stay.charges.map((c) => ({ description: c.description, amount: Number(c.amount), date: dateKey(c.createdAt) })),
            extraCharges: b.extraCharges,
            extrasService: b.extrasService,
            extrasTaxPercent: b.extrasTaxPercent,
            // GST jo extras ke daam mein pehle se hai (sirf dikhana) / upar se juda
            extrasTaxInside: xt.inside,
            extrasTaxAdded: xt.added,
            extrasTotal: b.extrasTotal,
            total: b.total,
            paid: b.paid,
            due: b.due,
          };
        })(),
        requests: requests.map((r) => ({ ...r, total: Number(r.total) })),
      },
    });
  } catch (error) {
    console.error("Room page error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("verify"), last4: z.string().regex(/^\d{4}$/, "Enter the last 4 digits") }),
  z.object({
    action: z.literal("items"),
    pass: z.string(),
    items: z.array(z.object({ itemId: z.string().min(1), qty: z.coerce.number().int().min(1).max(20) })).min(1, "Choose at least one item").max(20),
    message: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal("order"),
    pass: z.string(),
    items: z
      .array(
        z.object({
          menuItemId: z.string().min(1),
          variantId: z.string().optional().nullable(),
          addonIds: z.array(z.string()).max(20).default([]),
          qty: z.coerce.number().int().min(1).max(20),
        })
      )
      .min(1, "Your cart is empty")
      .max(40),
    message: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal("staff"),
    pass: z.string(),
    staffType: z.enum(STAFF_TYPES.map((t) => t.key) as [string, ...string[]]),
    message: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal("feedback"),
    pass: z.string(),
    message: z.string().trim().min(3, "Please write a few words").max(1000),
    rating: z.coerce.number().int().min(1).max(5).optional(),
  }),
  z.object({ action: z.literal("cancel"), pass: z.string(), requestId: z.string().min(1) }),
]);

export async function POST(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const body = parsed.data;

    const c = await context(token);
    if (!c) return jsonError("This QR is not active. Please ask the reception.", 404);
    const { entry, room, stay } = c;
    if (!stay) return jsonError("No guest is checked in to this room right now", 400);

    if (body.action === "verify") {
      // Andaaze se 4 ank try karne wale ko rok — 15 min mein 6 baar
      if (!(await rateLimit(`room-verify:${clientIp(request)}:${room.id}`, 6, 15 * 60_000))) {
        return jsonError("Too many tries. Please wait 15 minutes or ask the reception.", 429);
      }
      if (stay.guest.phone.slice(-4) !== body.last4) return jsonError("Those digits do not match the booking. Please try again.", 400);
      return NextResponse.json({ success: true, data: { pass: makePass(stay.id, room.id) } });
    }

    if (readPass(body.pass, room.id) !== stay.id) return jsonError("Please confirm your mobile number again", 401);
    if (!(await rateLimit(`room-req:${stay.id}`, 30, 60 * 60_000))) {
      return jsonError("Too many requests. Please call the reception.", 429);
    }

    const common = { restaurantId: entry.outlet.restaurantId, outletId: entry.outlet.id, roomId: room.id, bookingId: stay.id };
    // Room service staff ke phone pe — app band ho tab bhi
    const ping = (what: string) =>
      notifyHotel(entry.outlet.restaurantId, { title: `Room ${room.number}`, body: what, url: "/hotel/dashboard/room-service", tag: "room-service" }, "housekeeping", entry.outlet.id).catch(() => {});

    if (body.action === "cancel") {
      const { count } = await db.serviceRequest.updateMany({
        where: { id: body.requestId, bookingId: stay.id, status: "NEW" },
        data: { status: "CANCELLED" },
      });
      if (!count) return jsonError("The staff has already started on this. Please call the reception.", 400);
      return NextResponse.json({ success: true });
    }

    if (body.action === "items") {
      const found = await db.serviceItem.findMany({
        where: { id: { in: body.items.map((i) => i.itemId) }, outletId: entry.outlet.id, kind: "FREE", isActive: true },
        select: { id: true, name: true, maxQty: true },
      });
      const lines: ServiceLine[] = [];
      for (const i of body.items) {
        const item = found.find((f) => f.id === i.itemId);
        if (!item) return jsonError("One of the items is not available any more. Please refresh.", 400);
        if (i.qty > item.maxQty) return jsonError(`You can ask for at most ${item.maxQty} × ${item.name} at a time`, 400);
        lines.push({ itemId: item.id, name: item.name, qty: i.qty, price: 0 });
      }
      await db.serviceRequest.create({ data: { ...common, kind: "ITEMS", items: lines, message: body.message || null } });
      await ping(`Free items: ${lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}`);
      return NextResponse.json({ success: true });
    }

    if (body.action === "order") {
      // Menu order — naam/daam abhi ke DB se (guest ka bheja daam kabhi nahi)
      const found = await db.menuItem.findMany({
        where: { id: { in: body.items.map((i) => i.menuItemId) }, outletId: entry.outlet.id, isAvailable: true, category: { isActive: true } },
        include: { variants: { where: { isAvailable: true } }, addons: { where: { isAvailable: true } } },
      });
      const lines: ServiceLine[] = [];
      for (const i of body.items) {
        const item = found.find((f) => f.id === i.menuItemId);
        if (!item) return jsonError("One of the dishes is not available any more. Please refresh the menu.", 400);
        let price = Number(item.basePrice);
        let variant: string | null = null;
        if (item.variants.length) {
          const v = item.variants.find((x) => x.id === i.variantId);
          if (!v) return jsonError(`Please choose a size for ${item.name}`, 400);
          price = Number(v.price);
          variant = v.name;
        }
        const addons = Array.from(new Set(i.addonIds)).map((id) => item.addons.find((a) => a.id === id));
        if (addons.some((a) => !a)) return jsonError(`An add-on for ${item.name} is not available any more`, 400);
        price += addons.reduce((sum, a) => sum + Number(a!.price), 0);
        lines.push({ itemId: item.id, name: item.name, qty: i.qty, price: Math.round(price * 100) / 100, variant, addons: addons.map((a) => a!.name) });
      }
      const total = Math.round(lines.reduce((sum, l) => sum + l.qty * l.price, 0) * 100) / 100;
      await db.serviceRequest.create({ data: { ...common, kind: "ORDER", items: lines, total, message: body.message || null } });
      await ping(`Food order ₹${total}: ${lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}`);
      return NextResponse.json({ success: true });
    }

    if (body.action === "staff") {
      await db.serviceRequest.create({ data: { ...common, kind: "STAFF", staffType: body.staffType, message: body.message || null } });
      await ping(STAFF_TYPES.find((t) => t.key === body.staffType)?.label ?? "Staff request");
      return NextResponse.json({ success: true });
    }

    await db.serviceRequest.create({ data: { ...common, kind: "FEEDBACK", message: body.message, rating: body.rating ?? null } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Room request error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
