import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { db } from "@/lib/db";
import { listOutlets } from "@/lib/outlets";
import { requireAuth, jsonError, type AuthContext, forgetMembership } from "@/lib/api";
import { ACCESS_OPTIONS } from "@/lib/permissions";

// Owner sab add kar sakta hai (owner chhod ke), Manager sirf neeche wale roles
function assignableRoles(actorRole: string): UserRole[] {
  if (actorRole === "OWNER") return ["MANAGER", "CASHIER", "KITCHEN", "WAITER"];
  if (actorRole === "MANAGER") return ["CASHIER", "KITCHEN", "WAITER"];
  return [];
}

// Kisi staff member ko change karne ka haq hai ya nahi
async function findManageable(ctx: AuthContext, restaurantUserId: string) {
  const member = await db.restaurantUser.findFirst({
    where: { id: restaurantUserId, restaurantId: ctx.restaurantId },
  });
  if (!member) return { error: jsonError("Staff member not found", 404) };
  if (member.userId === ctx.userId) return { error: jsonError("You cannot change your own role or access", 400) };
  if (!assignableRoles(ctx.role).includes(member.role)) {
    return { error: jsonError("You do not have permission to modify this member", 403) };
  }
  return { member };
}

// GET — Restaurant ka staff
export async function GET() {
  try {
    const auth = await requireAuth("staff");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const members = await db.restaurantUser.findMany({
      where: { restaurantId: ctx.restaurantId },
      include: { user: { select: { name: true, email: true, phone: true, isActive: true } } },
      orderBy: { createdAt: "asc" },
    });

    const outlets = await listOutlets(ctx.restaurantId);
    return NextResponse.json({
      success: true,
      data: {
        myRole: ctx.role,
        assignableRoles: assignableRoles(ctx.role),
        // Ek se zyada branch ho toh staff ko branch de sakte hain
        outlets: outlets.map((o) => ({ id: o.id, name: o.name })),
        staff: members.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.user.name,
          email: m.user.email,
          phone: m.user.phone,
          role: m.role,
          outletId: m.outletId,
          // Owner ka chuna access — null = role ka default
          access: m.customAccess ? m.access : null,
          isActive: m.isActive && m.user.isActive,
          isMe: m.userId === ctx.userId,
          createdAt: m.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("Get staff error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Please enter a name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email"),
  phone: z.string().trim().max(15).optional(),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  role: z.enum(["MANAGER", "CASHIER", "KITCHEN", "WAITER"]),
});

// POST — Naya staff member add karo
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("staff");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const { name, email, phone, password, role } = parsed.data;

    if (!assignableRoles(ctx.role).includes(role)) {
      return jsonError(`You cannot add a ${role}`, 403);
    }

    const existingUser = await db.user.findUnique({
      where: { email },
      include: { restaurantUsers: { where: { restaurantId: ctx.restaurantId } } },
    });

    if (existingUser?.restaurantUsers.length) {
      return jsonError("This email is already on your staff list", 409);
    }

    // Email ka account pehle se hai (kisi aur restaurant ka) — naya password set nahi karte
    if (existingUser) {
      return jsonError(
        "An account with this email already exists. Please use a different email for this staff member.",
        409
      );
    }

    const member = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name,
          email,
          phone: phone || null,
          password: await bcrypt.hash(password, 12),
        },
      });
      return tx.restaurantUser.create({
        data: { userId: user.id, restaurantId: ctx.restaurantId, role },
      });
    });

    return NextResponse.json({ success: true, data: { id: member.id } });
  } catch (error) {
    console.error("Create staff error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH — Role change / access on-off / password reset
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("staff");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { restaurantUserId, role, isActive, password, outletId, access } = await request.json();

    // Access sirf owner chune (array = ye sections; null = role ka default)
    let accessData: { customAccess: boolean; access: string[] } | undefined;
    if (access !== undefined) {
      if (ctx.role !== "OWNER") return jsonError("Only the owner can change staff access", 403);
      if (access === null) accessData = { customAccess: false, access: [] };
      else if (Array.isArray(access) && access.every((a) => typeof a === "string")) {
        const allowed = new Set(ACCESS_OPTIONS.map((o) => o.section as string));
        accessData = { customAccess: true, access: [...new Set(access as string[])].filter((a) => allowed.has(a)) };
      } else return jsonError("Invalid access list", 400);
    }

    // Branch dena — null = sab branches
    if (outletId !== undefined && outletId !== null) {
      const ok = (await listOutlets(ctx.restaurantId)).some((o) => o.id === outletId);
      if (!ok) return jsonError("Branch not found", 400);
    }

    const found = await findManageable(ctx, restaurantUserId);
    if (found.error) return found.error;
    const member = found.member;

    if (role !== undefined && !assignableRoles(ctx.role).includes(role)) {
      return jsonError("You cannot assign this role", 403);
    }

    if (password !== undefined && (typeof password !== "string" || password.length < 8)) {
      return jsonError("Password must be at least 8 characters", 400);
    }

    // Ek hi login chaaron apps (restaurant / hotel / billiard / gym) mein chalta hai. Ye staff kisi aur business mein bhi hai
    // (apna business ya doosri naukri) toh password yahan se nahi badalte — warna yahan ka owner uske doosre business mein ghus sakta hai.
    if (password) {
      const elsewhere = await db.restaurantUser.count({ where: { userId: member.userId, restaurantId: { not: ctx.restaurantId } } });
      if (elsewhere > 0) {
        return jsonError("This person also uses AADANT28 with another business, so their password can't be changed here. Ask them to use \"Forgot password\" on the login page.", 403);
      }
    }

    await db.$transaction(async (tx) => {
      await tx.restaurantUser.update({
        where: { id: member.id },
        data: {
          role: role ?? undefined,
          isActive: typeof isActive === "boolean" ? isActive : undefined,
          outletId: outletId === undefined ? undefined : outletId,
          ...accessData,
        },
      });
      if (password) {
        await tx.user.update({
          where: { id: member.userId },
          // Staff ke purane logins band — naye password se dobara login
          data: { password: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } },
        });
      }
    });
    forgetMembership(member.userId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update staff error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — Staff ko restaurant se hatao
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("staff");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const id = new URL(request.url).searchParams.get("id") || "";
    const found = await findManageable(ctx, id);
    if (found.error) return found.error;

    await db.restaurantUser.delete({ where: { id: found.member.id } });
    forgetMembership(found.member.userId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete staff error:", error);
    return jsonError("Something went wrong", 500);
  }
}
