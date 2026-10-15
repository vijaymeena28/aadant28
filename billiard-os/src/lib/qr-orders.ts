import { db } from "@/lib/db";

export const QR_ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PAID",
  "IN_PROGRESS",
  "SHIPPED",
  "COMPLETED",
  "CLOSED",
  "CANCELLED",
] as const;

export type QrTableSnapshot = { tableId: string; label: string; areaName: string; qrUrl: string };

// Payment confirm → PAID. Idempotent (checkout verify + webhook dono)
export async function markQrOrderPaid(razorpayOrderId: string, razorpayPaymentId: string) {
  const res = await db.qrOrder.updateMany({
    where: { razorpayOrderId, status: "PENDING_PAYMENT" },
    data: { status: "PAID", razorpayPaymentId, paidAt: new Date() },
  });
  return res.count > 0;
}

export function qrOrderJson(o: Awaited<ReturnType<typeof db.qrOrder.findFirst>> & object) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    restaurantId: o.restaurantId,
    status: o.status,
    productName: o.productName,
    unitPrice: Number(o.unitPrice),
    quantity: o.quantity,
    total: Number(o.total),
    tables: o.tables as QrTableSnapshot[],
    ship: { name: o.shipName, phone: o.shipPhone, address: o.shipAddress, city: o.shipCity, pincode: o.shipPincode },
    trackingInfo: o.trackingInfo,
    adminNote: o.adminNote,
    paidAt: o.paidAt,
    createdAt: o.createdAt,
  };
}
