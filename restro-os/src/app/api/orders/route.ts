import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

// GET — Restaurant ke orders lao
export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const today = searchParams.get("today");

    const where: any = { restaurantId: session.restaurantId };

    // Status filter
    if (status) {
      where.status = status;
    }

    // Today filter
    if (today === "true") {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      where.createdAt = { gte: todayStart };
    }

    const orders = await db.order.findMany({
      where,
      include: {
        items: {
          include: { addons: true },
        },
        session: {
          include: {
            table: { select: { label: true } },
            customer: { select: { name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    // Format response
    const formatted = orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      roundNumber: order.roundNumber,
      tableLabel: order.session.table.label,
      customerName: order.session.customer?.name || null,
      customerPhone: order.session.customer?.phone || null,
      specialInstruction: order.specialInstruction,
      subtotal: Number(order.subtotal),
      tax: Number(order.tax),
      total: Number(order.total),
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        name: item.itemName,
        variant: item.variantName,
        quantity: item.quantity,
        price: Number(item.totalPrice),
        instruction: item.specialInstruction,
        addons: item.addons.map((a) => a.addonName),
      })),
    }));

    return NextResponse.json({ success: true, data: formatted });
  } catch (error) {
    console.error("Get orders error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// PATCH — Order status update karo
export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { orderId, status } = body;

    if (!orderId || !status) {
      return NextResponse.json(
        { success: false, error: "Order ID aur status zaroori hai" },
        { status: 400 }
      );
    }

    const validStatuses = ["ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED"];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid status" },
        { status: 400 }
      );
    }

    // Verify order belongs to restaurant
    const order = await db.order.findFirst({
      where: { id: orderId, restaurantId: session.restaurantId },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    // Update order + add status history
    const updated = await db.$transaction(async (tx) => {
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: { status },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: status,
          changedBy: session.userId,
        },
      });

      // KOT status bhi update karo
      if (status === "PREPARING") {
        await tx.kOT.updateMany({
          where: { orderId },
          data: { status: "PREPARING" },
        });
      } else if (status === "COMPLETED" || status === "READY") {
        await tx.kOT.updateMany({
          where: { orderId },
          data: { status: "COMPLETED" },
        });
      }

      // Session close karo agar COMPLETED
      if (status === "COMPLETED") {
        const sessionOrders = await tx.order.findMany({
          where: { sessionId: order.sessionId },
        });
        const allCompleted = sessionOrders.every(
          (o) => o.id === orderId ? true : o.status === "COMPLETED" || o.status === "CANCELLED"
        );
        if (allCompleted) {
          await tx.diningSession.update({
            where: { id: order.sessionId },
            data: { status: "CLOSED", closedAt: new Date() },
          });
        }
      }

      return updatedOrder;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update order error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}