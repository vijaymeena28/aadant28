import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { forgetOutlets, listOutlets } from "@/lib/outlets";
import { activeSubscriptionForOutlet, activeSubscriptionForRestaurant } from "@/lib/subscription";

// GET — saari branches, har ek ka plan (main = restaurant ka plan, baaki = apna)
export async function GET() {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const [rows, active] = await Promise.all([
      db.outlet.findMany({
        where: { restaurantId },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, address: true, city: true, phone: true, isActive: true, _count: { select: { tables: true, menuItems: true } } },
      }),
      listOutlets(restaurantId),
    ]);
    const mainId = active[0]?.id;
    const plans = await Promise.all(
      rows.map((o) => (o.id === mainId ? activeSubscriptionForRestaurant(restaurantId) : activeSubscriptionForOutlet(o.id)))
    );
    return NextResponse.json({
      success: true,
      data: {
        current: auth.ctx.outletId,
        isOwner: auth.ctx.role === "OWNER",
        outlets: rows.map((o, i) => ({
          id: o.id,
          name: o.name,
          address: o.address,
          city: o.city,
          phone: o.phone,
          isActive: o.isActive,
          isMain: o.id === mainId,
          tables: o._count.tables,
          dishes: o._count.menuItems,
          planEndsOn: plans[i]?.endDate ?? null,
        })),
      },
    });
  } catch (error) {
    console.error("Outlets load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Give the branch a name").max(60),
  address: z.string().trim().max(200).optional(),
  city: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(20).optional(),
  copyFromOutletId: z.string().max(100).optional(),
});

// POST — nayi branch (sirf owner); chahe toh kisi branch ka menu copy
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    if (auth.ctx.role !== "OWNER") return jsonError("Only the owner can add a branch", 403);
    const { restaurantId } = auth.ctx;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid branch", 400);
    const d = parsed.data;
    if ((await db.outlet.count({ where: { restaurantId } })) >= 20) return jsonError("You can have up to 20 branches", 400);
    if (d.copyFromOutletId && !(await db.outlet.findFirst({ where: { id: d.copyFromOutletId, restaurantId } }))) {
      return jsonError("Branch to copy from was not found", 400);
    }

    const outlet = await db.outlet.create({
      data: { restaurantId, name: d.name, address: d.address || null, city: d.city || null, phone: d.phone || null },
    });
    forgetOutlets(restaurantId);
    // Gym — plan list nayi branch mein copy
    const copied = d.copyFromOutletId ? await copyGymPlans(d.copyFromOutletId, outlet) : null;
    return NextResponse.json({ success: true, data: { id: outlet.id, copied } });
  } catch (error) {
    console.error("Outlet create error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(2).max(60).optional(),
  address: z.string().trim().max(200).optional(),
  city: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(20).optional(),
  isActive: z.boolean().optional(),
});

// PATCH — naam/pata badlo, branch band/chalu (main branch band nahi hoti)
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const d = parsed.data;
    const outlet = await db.outlet.findFirst({ where: { id: d.id, restaurantId } });
    if (!outlet) return jsonError("Branch not found", 404);
    if (d.isActive !== undefined) {
      if (auth.ctx.role !== "OWNER") return jsonError("Only the owner can turn a branch on or off", 403);
      const main = (await listOutlets(restaurantId))[0];
      if (!d.isActive && main?.id === outlet.id) return jsonError("The main branch cannot be turned off", 400);
    }
    await db.outlet.update({
      where: { id: outlet.id },
      data: {
        name: d.name,
        address: d.address !== undefined ? d.address || null : undefined,
        city: d.city !== undefined ? d.city || null : undefined,
        phone: d.phone !== undefined ? d.phone || null : undefined,
        isActive: d.isActive,
      },
    });
    forgetOutlets(restaurantId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Outlet update error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Nayi branch — purani branch ke plans saath mein (members nahi)
async function copyGymPlans(fromOutletId: string, to: { id: string; restaurantId: string }) {
  const plans = await db.gymPlan.findMany({ where: { outletId: fromOutletId } });
  await db.gymPlan.createMany({
    data: plans.map((p) => ({ name: p.name, category: p.category, durationDays: p.durationDays, price: p.price, admissionFee: p.admissionFee, ptSessions: p.ptSessions, maxFreezeDays: p.maxFreezeDays, isActive: p.isActive, sortOrder: p.sortOrder, outletId: to.id, restaurantId: to.restaurantId })),
  });
  return { plans: plans.length };
}
