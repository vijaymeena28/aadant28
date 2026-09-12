import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import bcrypt from "bcryptjs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email aur password daalo" },
        { status: 400 }
      );
    }

    // Find user
    const user = await db.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        restaurantUsers: {
          include: { restaurant: true },
          where: { isActive: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Email ya password galat hai" },
        { status: 401 }
      );
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return NextResponse.json(
        { success: false, error: "Email ya password galat hai" },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { success: false, error: "Account suspended hai. Support se contact karo." },
        { status: 403 }
      );
    }

    // Create session
    const session = await getSession();
    session.userId = user.id;
    session.email = user.email;
    session.name = user.name;
    session.isSaasAdmin = user.isSaasAdmin;

    // Agar user kisi restaurant se linked hai
    if (user.restaurantUsers.length > 0) {
      const ru = user.restaurantUsers[0];
      session.restaurantId = ru.restaurant.id;
      session.restaurantName = ru.restaurant.name;
      session.role = ru.role;
    }

    await session.save();

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        hasRestaurant: user.restaurantUsers.length > 0,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}