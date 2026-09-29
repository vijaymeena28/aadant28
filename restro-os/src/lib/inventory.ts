import { Prisma, InventoryDeductAt } from "@prisma/client";
import { db } from "@/lib/db";

// Inventory — kachcha maal. Har badlav StockMove mein (audit trail), currentQty saath mein update
type Tx = Prisma.TransactionClient;

export const UNITS = ["kg", "g", "l", "ml", "pcs"] as const;

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r2 = (n: number) => Math.round(n * 100) / 100;

export async function getInventorySettings(restaurantId: string, tx: Tx | typeof db = db) {
  const s = await tx.inventorySettings.findUnique({ where: { restaurantId } });
  return { autoDeduct: s?.autoDeduct ?? false, deductAt: (s?.deductAt ?? "KITCHEN") as InventoryDeductAt };
}

export class InventoryError extends Error {}

// Maal ka record + stock update — ek hi jagah se
async function move(
  tx: Tx,
  p: {
    restaurantId: string;
    stockItemId: string;
    type: Prisma.StockMoveCreateInput["type"];
    qty: number; // + aaya, - gaya
    unitCost?: number;
    reason?: string;
    orderId?: string;
    supplierId?: string;
    billNo?: string;
    createdBy?: string;
  }
) {
  const item = await tx.stockItem.findFirst({ where: { id: p.stockItemId, restaurantId: p.restaurantId } });
  if (!item) throw new InventoryError("Stock item not found");
  const unitCost = p.unitCost ?? Number(item.avgCost);
  await tx.stockMove.create({
    data: {
      restaurantId: p.restaurantId,
      stockItemId: item.id,
      type: p.type,
      qty: r3(p.qty),
      unitCost: r2(unitCost),
      totalCost: r2(Math.abs(p.qty) * unitCost),
      reason: p.reason,
      orderId: p.orderId,
      supplierId: p.supplierId,
      billNo: p.billNo,
      createdBy: p.createdBy,
    },
  });
  return tx.stockItem.update({ where: { id: item.id }, data: { currentQty: { increment: r3(p.qty) } } });
}

// Supplier se maal aaya — average rate update (purana stock × purana rate + naya)
export async function recordPurchase(
  tx: Tx,
  p: { restaurantId: string; stockItemId: string; qty: number; unitCost: number; supplierId?: string; billNo?: string; createdBy?: string }
) {
  if (p.qty <= 0) throw new InventoryError("Quantity must be more than 0");
  const item = await tx.stockItem.findFirst({ where: { id: p.stockItemId, restaurantId: p.restaurantId } });
  if (!item) throw new InventoryError("Stock item not found");
  const cur = Math.max(Number(item.currentQty), 0);
  const avg = cur > 0 ? (cur * Number(item.avgCost) + p.qty * p.unitCost) / (cur + p.qty) : p.unitCost;
  await tx.stockItem.update({ where: { id: item.id }, data: { avgCost: r2(avg) } });
  return move(tx, { ...p, type: "PURCHASE", qty: p.qty });
}

export async function recordWastage(
  tx: Tx,
  p: { restaurantId: string; stockItemId: string; qty: number; reason: string; createdBy?: string }
) {
  if (p.qty <= 0) throw new InventoryError("Quantity must be more than 0");
  return move(tx, { ...p, type: "WASTAGE", qty: -p.qty });
}

// Ginti ke baad — asli stock set karo, farak ADJUSTMENT mein
export async function recordCount(
  tx: Tx,
  p: { restaurantId: string; stockItemId: string; countedQty: number; createdBy?: string }
) {
  if (p.countedQty < 0) throw new InventoryError("Counted quantity cannot be negative");
  const item = await tx.stockItem.findFirst({ where: { id: p.stockItemId, restaurantId: p.restaurantId } });
  if (!item) throw new InventoryError("Stock item not found");
  const diff = r3(p.countedQty - Number(item.currentQty));
  if (diff === 0) return item;
  return move(tx, { ...p, type: "ADJUSTMENT", qty: diff, reason: `Stock count: ${p.countedQty} ${item.unit}` });
}

// Order ke items ki recipe se maal ghatao — idempotent (ek order pe ek hi baar)
export async function deductForOrder(tx: Tx, restaurantId: string, orderId: string, createdBy?: string) {
  const already = await tx.stockMove.count({ where: { orderId, type: "SALE" } });
  if (already > 0) return 0;

  const items = await tx.orderItem.findMany({ where: { orderId }, select: { menuItemId: true, quantity: true } });
  if (items.length === 0) return 0;
  const lines = await tx.recipeLine.findMany({ where: { menuItemId: { in: items.map((i) => i.menuItemId) } } });
  if (lines.length === 0) return 0;

  // Ek stock item kai dishes mein ho sakta hai — jod ke ek entry
  const need = new Map<string, number>();
  for (const it of items) {
    for (const l of lines.filter((x) => x.menuItemId === it.menuItemId)) {
      need.set(l.stockItemId, (need.get(l.stockItemId) || 0) + Number(l.qty) * it.quantity);
    }
  }
  for (const [stockItemId, qty] of Array.from(need.entries())) {
    await move(tx, { restaurantId, stockItemId, type: "SALE", qty: -qty, orderId, createdBy, reason: "Recipe" });
  }
  return need.size;
}

// Order cancel — jo ghata tha wapas (sirf ek baar)
export async function reverseForOrder(tx: Tx, restaurantId: string, orderId: string, createdBy?: string) {
  const [sales, reversed] = await Promise.all([
    tx.stockMove.findMany({ where: { orderId, type: "SALE" } }),
    tx.stockMove.count({ where: { orderId, type: "SALE_REVERSAL" } }),
  ]);
  if (sales.length === 0 || reversed > 0) return 0;
  for (const s of sales) {
    await move(tx, {
      restaurantId,
      stockItemId: s.stockItemId,
      type: "SALE_REVERSAL",
      qty: -Number(s.qty),
      unitCost: s.unitCost != null ? Number(s.unitCost) : undefined,
      orderId,
      createdBy,
      reason: "Order cancelled",
    });
  }
  return sales.length;
}

// Hook: order kitchen mein gaya (settings KITCHEN ho tab)
export async function onOrderToKitchen(tx: Tx, restaurantId: string, orderId: string) {
  const s = await getInventorySettings(restaurantId, tx);
  if (s.autoDeduct && s.deductAt === "KITCHEN") await deductForOrder(tx, restaurantId, orderId);
}

// Hook: bill settle (settings BILL ho tab) — table ke saare billable orders
export async function onBillSettled(tx: Tx, restaurantId: string, orderIds: string[], createdBy?: string) {
  const s = await getInventorySettings(restaurantId, tx);
  if (!s.autoDeduct || s.deductAt !== "BILL") return;
  for (const id of orderIds) await deductForOrder(tx, restaurantId, id, createdBy);
}

// Hook: order cancel — mode koi bhi ho, ghata hua maal wapas
export async function onOrderCancelled(tx: Tx, restaurantId: string, orderId: string, createdBy?: string) {
  await reverseForOrder(tx, restaurantId, orderId, createdBy);
}

export function isLow(item: { currentQty: unknown; lowStockLevel: unknown }) {
  const level = Number(item.lowStockLevel);
  return level > 0 && Number(item.currentQty) <= level;
}

// Stock jodna/badalna — Owner/Manager. Kitchen sirf dekhe aur kharab maal likhe
export const INVENTORY_MANAGERS = ["OWNER", "MANAGER"];
