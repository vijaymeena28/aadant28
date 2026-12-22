import { z } from "zod";
import { OrderPaymentMode, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { nextSeq } from "@/lib/counter";
import { lockTable } from "@/lib/locks";
import { todayKey } from "@/lib/time";
import { activateOrderSideEffects } from "@/lib/payments";
import { bestOffer, toOfferRule, type OfferLine } from "@/lib/offers";
import { comboPartsText, readComboParts } from "@/lib/combos";
import { tierDiscount, tierForPhone } from "@/lib/loyalty-tiers";

// Order banane ka common logic — customer QR (public) aur staff "New Order" dono yahi use karte hain

// Customer/staff ko dikhane layak error — baaki sab "Something went wrong"
export class OrderError extends Error {}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const orderItemsSchema = z
  .array(
    z.object({
      menuItemId: z.string().min(1).max(100),
      variantId: z.string().max(100).nullish(),
      quantity: z.number().int().min(1).max(50),
      specialInstruction: z.string().trim().max(200).optional(),
      // Upsell sujhav ("Goes well with") se joda gaya
      upsell: z.boolean().optional(),
      addons: z
        .array(
          z.object({
            addonId: z.string().min(1).max(100),
            quantity: z.number().int().min(1).max(10).optional(),
          })
        )
        .max(20)
        .optional(),
    })
  )
  .min(1, "Your cart is empty")
  .max(50, "A maximum of 50 items is allowed per order");

export type OrderItemInput = z.infer<typeof orderItemsSchema>[number];

// Prices hamesha database se — client ka bheja price kabhi nahi.
// restaurantId diya ho toh owner ka chalu offer (Happy Hour waghera) bhi lagta hai — sabse faydemand ek.
// customerPhone ho toh loyalty level (Gold waghera) ki chhoot bhi dekhi jaati hai — offer ya level, jo zyada.
export async function priceItems(outletId: string, items: OrderItemInput[], taxPercent: number, restaurantId?: string, customerPhone?: string) {
  const menuItemIds = Array.from(new Set(items.map((i) => i.menuItemId)));
  const menuItems = await db.menuItem.findMany({
    where: { id: { in: menuItemIds }, outletId, isAvailable: true, category: { isActive: true } },
    include: { variants: true, addons: true },
  });
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));

  let subtotal = 0;
  const offerLines: OfferLine[] = [];
  const orderItems = items.map((item) => {
    const menuItem = menuMap.get(item.menuItemId);
    if (!menuItem) {
      throw new OrderError("Some items in your cart are no longer available. Please refresh the menu.");
    }

    let unitPrice = Number(menuItem.basePrice);
    let variantName: string | null = null;

    if (item.variantId) {
      const variant = menuItem.variants.find((v) => v.id === item.variantId && v.isAvailable);
      if (!variant) {
        throw new OrderError(`The selected option for "${menuItem.name}" is no longer available`);
      }
      unitPrice = Number(variant.price);
      variantName = variant.name;
    }

    let addonTotal = 0;
    const orderAddons = (item.addons || []).map((addon) => {
      const menuAddon = menuItem.addons.find((a) => a.id === addon.addonId && a.isAvailable);
      if (!menuAddon) {
        throw new OrderError(`An add-on for "${menuItem.name}" is no longer available`);
      }
      const addonQty = addon.quantity || 1;
      addonTotal += Number(menuAddon.price) * addonQty;
      return {
        addonName: menuAddon.name,
        addonPrice: Number(menuAddon.price),
        quantity: addonQty,
      };
    });

    const totalPrice = round2((unitPrice + addonTotal) * item.quantity);
    subtotal += totalPrice;
    offerLines.push({ menuItemId: menuItem.id, categoryId: menuItem.categoryId, total: totalPrice });

    return {
      menuItemId: menuItem.id,
      variantId: item.variantId || null,
      itemName: menuItem.name,
      variantName,
      unitPrice,
      quantity: item.quantity,
      totalPrice,
      specialInstruction: item.specialInstruction || null,
      upsell: !!item.upsell,
      // Combo ke andar kya hai — KOT pe kitchen ko dikhe
      comboParts: menuItem.comboOf ? comboPartsText(readComboParts(menuItem.comboOf)) || null : null,
      addons: { create: orderAddons },
    };
  });

  subtotal = round2(subtotal);

  let discount = 0;
  let offerName: string | null = null;
  if (restaurantId) {
    const offers = await db.offer.findMany({ where: { restaurantId, isActive: true } });
    const best = bestOffer(offers.map(toOfferRule), offerLines, subtotal);
    if (best) {
      discount = best.discount;
      offerName = best.offer.name;
    }
    const member = await tierForPhone(restaurantId, customerPhone).catch(() => null);
    if (member?.current) {
      const d = tierDiscount(member.current, subtotal);
      if (d > discount) {
        discount = d;
        offerName = `${member.current.name} member`;
      }
    }
  }

  // Tax chhoot ke baad wale amount pe
  const tax = round2(((subtotal - discount) * taxPercent) / 100);
  return { orderItems, subtotal, discount, offerName, tax, total: round2(subtotal - discount + tax) };
}

export type PricedOrder = Awaited<ReturnType<typeof priceItems>>;

// Transaction mein sab — customer, session, order number, order, kitchen side-effects
export async function insertOrder(params: {
  restaurantId: string;
  outletId: string;
  tableId: string;
  priced: PricedOrder;
  paymentMode: OrderPaymentMode;
  customerName?: string;
  customerPhone?: string;
  consentGiven?: boolean;
  specialInstruction?: string;
  // Staff ne order liya — history mein uska naam
  createdBy?: string;
  // Parcel / Delivery — naya session in details ke saath
  session?: { orderType: string; source: string; deliveryAddress?: string | null; deliveryCharge?: number };
  // Offline liya order — device ka id (duplicate se bachav) aur asli samay
  clientRef?: string;
  createdAt?: Date;
}) {
  const { restaurantId, outletId, tableId, priced, paymentMode, customerName, customerPhone, consentGiven } = params;
  const isOnline = paymentMode !== "COUNTER";

  return db.$transaction(async (tx) => {
    // Is table pe ek waqt mein ek hi order/settle — duplicate session aur bina bill ke order se bachav
    await lockTable(tx, tableId);

    // 1. Customer handle karo (agar phone diya hai)
    let customerId: string | null = null;
    if (customerPhone) {
      // Naam sirf tab bharo jab pehle se khaali ho — QR pe koi bhi kisi regular ka number daal ke uska naam na badal de
      // (staff naam Customers page se theek kar sakta hai)
      const existing = await tx.customer.findUnique({
        where: { restaurantId_phone: { restaurantId, phone: customerPhone } },
        select: { name: true },
      });
      const customer = await tx.customer.upsert({
        where: { restaurantId_phone: { restaurantId, phone: customerPhone } },
        // totalOrders/totalSpend order kitchen mein jaane pe badhte hain (activateOrderSideEffects)
        update: {
          name: !existing?.name && customerName ? customerName : undefined,
          lastVisit: new Date(),
          ...(consentGiven ? { consentGiven: true } : {}),
        },
        create: {
          restaurantId,
          name: customerName || null,
          phone: customerPhone,
          consentGiven: consentGiven || false,
          totalOrders: 0,
          totalSpend: 0,
        },
      });
      customerId = customer.id;
    }

    // 2. Active dining session dhundho ya nayi banao
    let session = await tx.diningSession.findFirst({
      where: { tableId, status: "ACTIVE" },
    });
    if (!session) {
      session = await tx.diningSession.create({
        data: {
          tableId,
          outletId,
          restaurantId,
          customerId,
          ...(params.session
            ? {
                orderType: params.session.orderType,
                source: params.session.source,
                deliveryAddress: params.session.deliveryAddress || null,
                deliveryCharge: params.session.deliveryCharge ?? 0,
              }
            : {}),
        },
      });
    } else if (!session.customerId && customerId) {
      session = await tx.diningSession.update({
        where: { id: session.id },
        data: { customerId },
      });
    }

    // 3. Round number
    const existingOrders = await tx.order.count({ where: { sessionId: session.id } });

    // 4. Order number — atomic counter (IST date ke hisaab se daily reset)
    const orderNumber = await nextSeq(tx, `order:${restaurantId}:${todayKey()}`);
    const initialStatus = isOnline ? "AWAITING_PAYMENT" : "NEW";

    // 5. Order banao
    const order = await tx.order.create({
      data: {
        orderNumber,
        sessionId: session.id,
        outletId,
        restaurantId,
        tableId,
        customerId,
        roundNumber: existingOrders + 1,
        specialInstruction: params.specialInstruction || null,
        subtotal: priced.subtotal,
        discount: priced.discount,
        offerName: priced.offerName,
        tax: priced.tax,
        total: priced.total,
        status: initialStatus,
        paymentMode,
        clientRef: params.clientRef ?? null,
        ...(params.createdAt ? { createdAt: params.createdAt } : {}),
        items: { create: priced.orderItems },
        statusHistory: {
          create: { fromStatus: null, toStatus: initialStatus, changedBy: params.createdBy ?? null },
        },
        ...(isOnline
          ? { payment: { create: { restaurantId, mode: paymentMode, amount: priced.total } } }
          : {}),
      } satisfies Prisma.OrderUncheckedCreateInput,
      include: { items: { include: { addons: true } } },
    });

    // 6. Counter order turant kitchen mein — online order payment ke baad
    if (!isOnline) await activateOrderSideEffects(tx, order.id);

    return order;
    // Bade order + inventory (har recipe item ki entry) — 5 sec ki default seema kam padti thi
  }, { timeout: 15_000, maxWait: 10_000 });
}
