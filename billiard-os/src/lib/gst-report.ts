import { counterParts, paymentLabel } from "@/lib/invoice-payments";
import { SOURCE_LABEL, TYPE_LABEL } from "@/lib/takeaway";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";

// GST / CA report — tareekh (IST) ke beech settle hue bills: Summary, Bills, Items — Excel (.xlsx)

const IST_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;
const r2 = (n: number) => Math.round(n * 100) / 100;

const istStart = (date: string) => new Date(Date.parse(date + "T00:00:00Z") - IST_MS);
const istDate = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const istTime = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(11, 16);

// outletId = sirf us branch ke bills
export async function buildGstWorkbook(restaurantId: string, from: string, to: string, outletId?: string) {
  const start = istStart(from);
  const end = new Date(istStart(to).getTime() + DAY_MS);

  const [restaurant, invoices] = await Promise.all([
    db.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true, gstNumber: true, taxLabel: true } }),
    db.invoice.findMany({
      where: { restaurantId, ...(outletId ? { outletId } : {}), paymentStatus: "PAID", paidAt: { gte: start, lt: end } },
      orderBy: { paidAt: "asc" },
      select: {
        invoiceNumber: true, paidAt: true, createdAt: true, tableLabel: true, customerName: true, customerPhone: true,
        subtotal: true, discount: true, serviceCharge: true, taxPercent: true, taxAmount: true, total: true,
        paidOnline: true, paymentMethod: true, payments: true, sessionId: true, deliveryCharge: true, orderType: true, source: true,
      },
    }),
  ]);

  const branchName = outletId ? (await db.outlet.findUnique({ where: { id: outletId }, select: { name: true } }))?.name : null;
  const items = invoices.length
    ? await db.$queryRaw<{ name: string; variant: string | null; qty: number; amount: unknown }[]>`
        SELECT i."itemName" AS name, i."variantName" AS variant, SUM(i.quantity)::int AS qty, SUM(i."totalPrice") AS amount
        FROM order_items i JOIN orders o ON o.id = i."orderId"
        WHERE o."sessionId" = ANY(${invoices.map((v) => v.sessionId)}) AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
        GROUP BY 1, 2 ORDER BY qty DESC`
    : [];

  // Har bill ki line — taxable = items − discount + service charge (GST isi pe laga)
  const bills = invoices.map((v) => {
    const sub = Number(v.subtotal);
    const disc = Number(v.discount);
    const sc = Number(v.serviceCharge);
    // Delivery charge pe bhi GST laga (service charge jaisa)
    const dc = Number(v.deliveryCharge ?? 0);
    const tax = Number(v.taxAmount);
    const total = Number(v.total);
    const online = Number(v.paidOnline);
    return {
      no: v.invoiceNumber,
      date: istDate(v.paidAt ?? v.createdAt),
      time: istTime(v.paidAt ?? v.createdAt),
      table: v.tableLabel ?? "",
      type: v.source === "ZOMATO" || v.source === "SWIGGY" ? SOURCE_LABEL[v.source] : TYPE_LABEL[v.orderType] ?? v.orderType,
      customer: v.customerName ?? "",
      phone: v.customerPhone ?? "",
      sub, disc, sc, dc,
      taxable: r2(sub - disc + sc + dc),
      rate: Number(v.taxPercent),
      cgst: r2(tax / 2),
      sgst: r2(tax - r2(tax / 2)),
      tax, total, online,
      method: paymentLabel(v),
      parts: counterParts(v),
    };
  });

  const sum = (k: "sub" | "disc" | "sc" | "dc" | "taxable" | "cgst" | "sgst" | "tax" | "total" | "online") => r2(bills.reduce((a, b) => a + b[k], 0));
  const pay = { CASH: 0, UPI: 0, CARD: 0, OTHER: 0, ONLINE: 0 } as Record<string, number>;
  for (const b of bills) {
    pay.ONLINE += b.online;
    // Split bill — har hissa apne tareeke mein
    for (const p of b.parts) pay[p.method in pay ? p.method : "OTHER"] += p.amount;
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "AADANT28";
  const money = '"₹"#,##0.00';
  const head = (ws: ExcelJS.Worksheet) => {
    const row = ws.getRow(1);
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2E57" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };

  // 1. Summary
  const s = wb.addWorksheet("Summary");
  s.columns = [{ width: 32 }, { width: 22 }];
  const rows: [string, string | number][] = [
    ["Restaurant", restaurant?.name ?? ""],
    ["Branch", branchName ?? "All"],
    ["GSTIN", restaurant?.gstNumber ?? "—"],
    ["Period", `${from} to ${to}`],
    ["Bills", bills.length],
    ["", ""],
    ["Items total (before discount)", sum("sub")],
    ["Discount", sum("disc")],
    ["Service charge", sum("sc")],
    ["Delivery charge", sum("dc")],
    ["Taxable value", sum("taxable")],
    ["CGST", sum("cgst")],
    ["SGST", sum("sgst")],
    [`Total ${restaurant?.taxLabel ?? "GST"}`, sum("tax")],
    ["Bill total (incl. tax)", sum("total")],
    ["", ""],
    ["Paid by cash", r2(pay.CASH)],
    ["Paid by UPI", r2(pay.UPI)],
    ["Paid by card", r2(pay.CARD)],
    ["Paid online (Razorpay / UPI online)", r2(pay.ONLINE)],
    ["Other", r2(pay.OTHER)],
  ];
  rows.forEach(([k, v], i) => {
    const row = s.addRow([k, v]);
    row.getCell(1).font = { bold: i < 5 || k.startsWith("Total") || k.startsWith("Bill total") };
    if (typeof v === "number" && i > 5) row.getCell(2).numFmt = money;
  });
  s.addRow([]);
  s.addRow(["Generated by AADANT28 on " + istDate(new Date())]).getCell(1).font = { italic: true, color: { argb: "FF5B6B82" } };

  // 2. Bills
  const b = wb.addWorksheet("Bills");
  b.columns = [
    { header: "Bill no.", key: "no", width: 13 },
    { header: "Date", key: "date", width: 12 },
    { header: "Time", key: "time", width: 8 },
    { header: "Table / token", key: "table", width: 13 },
    { header: "Type", key: "type", width: 10 },
    { header: "Customer", key: "customer", width: 18 },
    { header: "Phone", key: "phone", width: 13 },
    { header: "Items total", key: "sub", width: 13, style: { numFmt: money } },
    { header: "Discount", key: "disc", width: 11, style: { numFmt: money } },
    { header: "Service charge", key: "sc", width: 14, style: { numFmt: money } },
    { header: "Delivery charge", key: "dc", width: 14, style: { numFmt: money } },
    { header: "Taxable value", key: "taxable", width: 14, style: { numFmt: money } },
    { header: "GST %", key: "rate", width: 7 },
    { header: "CGST", key: "cgst", width: 11, style: { numFmt: money } },
    { header: "SGST", key: "sgst", width: 11, style: { numFmt: money } },
    { header: "Total", key: "total", width: 13, style: { numFmt: money } },
    { header: "Paid online", key: "online", width: 12, style: { numFmt: money } },
    { header: "Payment", key: "method", width: 22 },
  ];
  bills.forEach((x) => b.addRow(x));
  const tot = b.addRow({ no: "TOTAL", sub: sum("sub"), disc: sum("disc"), sc: sum("sc"), dc: sum("dc"), taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), total: sum("total"), online: sum("online") });
  tot.font = { bold: true };
  head(b);

  // 3. Items
  const it = wb.addWorksheet("Items");
  it.columns = [
    { header: "Dish", key: "name", width: 32 },
    { header: "Size", key: "variant", width: 12 },
    { header: "Quantity", key: "qty", width: 10 },
    { header: "Amount (before discount)", key: "amount", width: 24, style: { numFmt: money } },
  ];
  items.forEach((x) => it.addRow({ name: x.name, variant: x.variant ?? "", qty: Number(x.qty), amount: r2(Number(x.amount ?? 0)) }));
  head(it);

  return { buffer: await wb.xlsx.writeBuffer(), bills: bills.length, name: restaurant?.name ?? "restaurant" };
}
