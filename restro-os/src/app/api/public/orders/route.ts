import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      tableQrId,
      customerName,
      customerPhone,
      consentGiven,
      specialInstruction,
      items,
    } = body;

    if (!tableQrId || !items || items.length === 0) {
      return NextResponse.json(
        { success: false, error: "Table aur items zaroori hain" },
        { status: 400 }
      );
    }

    // Table dhundho
    const table = await db.table.findUnique({
      where: { qrCodeId: tableQrId },
      include: { outlet: { include: { restaurant: true } } },
    });

    if (!table || !table.outlet.restaurant.isActive) {
      return NextResponse.json(
        { success: false, error: "Invalid table" },
        { status: 404 }
      );
    }

    const restaurant = table.outlet.restaurant;
    const outletId = table.outletId;
    const restaurantId = restaurant.id;

    // Transaction mein sab karo — ek bhi fail ho toh sab rollback
    const result = await db.$transaction(async (tx) => {
      // 1. Customer handle karo (agar phone diya hai)
      let customerId: string | null = null;

      if (customerPhone) {
        let customer = await tx.customer.findFirst({
          where: { restaurantId, phone: customerPhone },
        });

        if (customer) {
          // Existing customer — update karo
          customer = await tx.customer.update({
            where: { id: customer.id },
            data: {
              name: customerName || customer.name,
              lastVisit: new Date(),
              totalOrders: { increment: 1 },
            },
          });
        } else {
          // New customer banao
          customer = await tx.customer.create({
            data: {
              restaurantId,
              name: customerName || null,
              phone: customerPhone,
              consentGiven: consentGiven || false,
            },
          });
        }
        customerId = customer.id;
      }

      // 2. Active dining session dhundho ya nayi banao
      let session = await tx.diningSession.findFirst({
        where: {
          tableId: table.id,
          status: "ACTIVE",
        },
      });

      if (!session) {
        session = await tx.diningSession.create({
          data: {
            tableId: table.id,
            outletId,
            restaurantId,
            customerId,
          },
        });
      }

      // 3. Round number calculate karo
      const existingOrders = await tx.order.count({
        where: { sessionId: session.id },
      });

      // 4. Order number — aaj ka count for this restaurant
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const todayOrders = await tx.order.count({
        where: {
          restaurantId,
          createdAt: { gte: todayStart },
        },
      });

      // 5. Items process karo — prices verify karo database se
      let subtotal = 0;
      const orderItems: any[] = [];

      for (const item of items) {
        const menuItem = await tx.menuItem.findUnique({
          where: { id: item.menuItemId },
          include: { variants: true, addons: true },
        });

        if (!menuItem || !menuItem.isAvailable) {
          throw new Error(`Item "${item.menuItemId}" not available`);
        }

        // Price decide karo — variant ya base price
        let unitPrice = Number(menuItem.basePrice);
        let variantName: string | null = null;

        if (item.variantId) {
          const variant = menuItem.variants.find(
            (v) => v.id === item.variantId
          );
          if (variant) {
            unitPrice = Number(variant.price);
            variantName = variant.name;
          }
        }

        // Addons calculate karo
        let addonTotal = 0;
        const orderAddons: any[] = [];

        if (item.addons && item.addons.length > 0) {
          for (const addon of item.addons) {
            const menuAddon = menuItem.addons.find(
              (a) => a.id === addon.addonId
            );
            if (menuAddon) {
              const addonQty = addon.quantity || 1;
              addonTotal += Number(menuAddon.price) * addonQty;
              orderAddons.push({
                addonName: menuAddon.name,
                addonPrice: Number(menuAddon.price),
                quantity: addonQty,
              });
            }
          }
        }

        const totalPrice =
          (unitPrice + addonTotal) * (item.quantity || 1);
        subtotal += totalPrice;

        orderItems.push({
          menuItemId: menuItem.id,
          variantId: item.variantId || null,
          itemName: menuItem.name,
          variantName,
          unitPrice,
          quantity: item.quantity || 1,
          totalPrice,
          specialInstruction: item.specialInstruction || null,
          addons: {
            create: orderAddons,
          },
        });
      }

      // 6. Tax calculate karo
      const taxPercent = Number(restaurant.taxPercent) || 0;
      const tax = (subtotal * taxPercent) / 100;
      const total = subtotal + tax;

      // 7. Order banao
      const order = await tx.order.create({
        data: {
          orderNumber: todayOrders + 1,
          sessionId: session.id,
          outletId,
          restaurantId,
          tableId: table.id,
          customerId,
          roundNumber: existingOrders + 1,
          specialInstruction: specialInstruction || null,
          subtotal,
          tax,
          total,
          items: { create: orderItems },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: "NEW",
            },
          },
        },
        include: {
          items: { include: { addons: true } },
        },
      });

      // 8. KOT banao
      const todayKots = await tx.kOT.count({
        where: {
          outletId,
          createdAt: { gte: todayStart },
        },
      });

      await tx.kOT.create({
        data: {
          kotNumber: todayKots + 1,
          orderId: order.id,
          outletId,
          tableLabel: table.label,
          items: order.items.map((oi) => ({
            name: oi.itemName,
            variant: oi.variantName,
            qty: oi.quantity,
            addons: oi.addons.map((a) => a.addonName),
            instruction: oi.specialInstruction,
          })),
          instructions: specialInstruction || null,
        },
      });

      // 9. Customer total spend update
      if (customerId) {
        await tx.customer.update({
          where: { id: customerId },
          data: { totalSpend: { increment: total } },
        });
      }

      return order;
    });

    return NextResponse.json({
      success: true,
      data: {
        orderId: result.id,
        orderNumber: result.orderNumber,
        status: result.status,
        total: Number(result.total),
        items: result.items.length,
      },
    });
  } catch (error: any) {
    console.error("Place order error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Something went wrong",
      },
      { status: 500 }
    );
  }
}