import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { paymentLabel } from "@/lib/invoice-payments";
import { SOURCE_LABEL, TYPE_LABEL } from "@/lib/takeaway";

// "Download your data" — owner ka poora data ek Excel mein: bills, items (chuni tareekhen), customers, menu, staff, stock, bookings.
// Branch: bills / items / menu / bookings chuni hui branch ke; customers, staff, stock poore restaurant ke (wahi shared hain).

const IST_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;
const istStart = (date: string) => new Date(Date.parse(date + "T00:00:00Z") - IST_MS);
const istDate = (d: Date | null | undefined) => (d ? new Date(d.getTime() + IST_MS).toISOString().slice(0, 10) : "");
const istTime = (d: Date | null | undefined) => (d ? new Date(d.getTime() + IST_MS).toISOString().slice(11, 16) : "");
const num = (v: unknown) => Number(v ?? 0);

const FOOD: Record<string, string> = { VEG: "Veg", NON_VEG: "Non-veg", EGG: "Egg" };
const RES_STATUS: Record<string, string> = { BOOKED: "Booked", SEATED: "Seated", CANCELLED: "Cancelled", NO_SHOW: "No-show", WAITING: "Waiting", LEFT: "Left" };

export async function buildDataExport(restaurantId: string, outletId: string, from: string, to: string) {
  const start = istStart(from);
  const end = new Date(istStart(to).getTime() + DAY_MS);

  const [restaurant, outlet, invoices, orders, customers, categories, staff, users, stock, bookings] = await Promise.all([
    db.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true } }),
    db.outlet.findUnique({ where: { id: outletId }, select: { name: true } }),
    db.invoice.findMany({
      where: { restaurantId, outletId, paymentStatus: "PAID", paidAt: { gte: start, lt: end } },
      orderBy: { paidAt: "asc" },
    }),
    db.order.findMany({
      where: { restaurantId, outletId, createdAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
      orderBy: { createdAt: "asc" },
      select: {
        orderNumber: true,
        createdAt: true,
        session: { select: { table: { select: { label: true } }, invoice: { select: { invoiceNumber: true } } } },
        items: { select: { itemName: true, variantName: true, quantity: true, unitPrice: true, totalPrice: true, specialInstruction: true, addons: { select: { addonName: true } } } },
      },
    }),
    db.customer.findMany({ where: { restaurantId }, orderBy: { lastVisit: "desc" } }),
    db.menuCategory.findMany({
      where: { outletId },
      orderBy: { sortOrder: "asc" },
      select: {
        name: true,
        isActive: true,
        items: {
          orderBy: { sortOrder: "asc" },
          select: {
            name: true, basePrice: true, foodType: true, isAvailable: true, isBestseller: true, description: true,
            variants: { orderBy: { sortOrder: "asc" }, select: { name: true, price: true } },
            addons: { orderBy: { sortOrder: "asc" }, select: { name: true, price: true } },
          },
        },
      },
    }),
    db.staffMember.findMany({ where: { restaurantId }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    db.restaurantUser.findMany({
      where: { restaurantId },
      orderBy: { createdAt: "asc" },
      select: { role: true, isActive: true, createdAt: true, outletId: true, user: { select: { name: true, email: true } } },
    }),
    db.stockItem.findMany({ where: { restaurantId }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    db.reservation.findMany({ where: { outletId, time: { gte: start, lt: end } }, orderBy: { time: "asc" } }),
  ]);

  const tableLabels = new Map(
    (
      await db.table.findMany({
        where: { id: { in: [...new Set(bookings.map((b) => b.tableId).filter((x): x is string => !!x))] } },
        select: { id: true, label: true },
      })
    ).map((t) => [t.id, t.label])
  );

  const branchNames = new Map((await db.outlet.findMany({ where: { restaurantId }, select: { id: true, name: true } })).map((o) => [o.id, o.name]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "AADANT28";
  const money = '"₹"#,##0.00';
  const sheet = (name: string, columns: Partial<ExcelJS.Column>[]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = columns;
    const row = ws.getRow(1);
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2E57" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    return ws;
  };

  // 0. Kya hai is file mein
  const about = wb.addWorksheet("About");
  about.columns = [{ width: 26 }, { width: 50 }];
  [
    ["Restaurant", restaurant?.name ?? ""],
    ["Branch", outlet?.name ?? ""],
    ["Bills, items & bookings from", `${from} to ${to}`],
    ["Downloaded on", `${istDate(new Date())} ${istTime(new Date())} IST`],
    [],
    ["Bills", `${invoices.length} settled bills`],
    ["Order items", `${orders.reduce((a, o) => a + o.items.length, 0)} dishes ordered`],
    ["Customers", `${customers.length} (all branches)`],
    ["Menu", `${categories.reduce((a, c) => a + c.items.length, 0)} dishes (this branch)`],
    ["Staff", `${staff.length} staff, ${users.length} app logins`],
    ["Stock", `${stock.length} items`],
    ["Reservations", `${bookings.length} bookings & waitlist`],
  ].forEach((r, i) => {
    const row = about.addRow(r);
    if (i < 4) row.getCell(1).font = { bold: true };
  });
  about.getCell("A1").font = { bold: true, size: 13 };

  // 1. Bills
  const b = sheet("Bills", [
    { header: "Bill No.", key: "no", width: 13 },
    { header: "Date", key: "date", width: 12 },
    { header: "Time", key: "time", width: 8 },
    { header: "Table / Token", key: "table", width: 14 },
    { header: "Type", key: "type", width: 11 },
    { header: "Customer", key: "customer", width: 20 },
    { header: "Phone", key: "phone", width: 13 },
    { header: "Items total", key: "sub", width: 13, style: { numFmt: money } },
    { header: "Discount", key: "disc", width: 11, style: { numFmt: money } },
    { header: "Service charge", key: "sc", width: 14, style: { numFmt: money } },
    { header: "Delivery charge", key: "dc", width: 14, style: { numFmt: money } },
    { header: "GST", key: "tax", width: 11, style: { numFmt: money } },
    { header: "Total", key: "total", width: 13, style: { numFmt: money } },
    { header: "Paid online", key: "online", width: 12, style: { numFmt: money } },
    { header: "Payment", key: "method", width: 18 },
    { header: "Notes", key: "notes", width: 30 },
  ]);
  for (const v of invoices) {
    b.addRow({
      no: v.invoiceNumber,
      date: istDate(v.paidAt ?? v.createdAt),
      time: istTime(v.paidAt ?? v.createdAt),
      table: v.tableLabel ?? "",
      type: v.source === "ZOMATO" || v.source === "SWIGGY" ? SOURCE_LABEL[v.source] : TYPE_LABEL[v.orderType] ?? v.orderType,
      customer: v.customerName ?? "",
      phone: v.customerPhone ?? "",
      sub: num(v.subtotal),
      disc: num(v.discount),
      sc: num(v.serviceCharge),
      dc: num(v.deliveryCharge),
      tax: num(v.taxAmount),
      total: num(v.total),
      online: num(v.paidOnline),
      method: paymentLabel(v),
      notes: v.notes ?? "",
    });
  }

  // 2. Order items
  const it = sheet("Order items", [
    { header: "Date", key: "date", width: 12 },
    { header: "Time", key: "time", width: 8 },
    { header: "Order No.", key: "order", width: 10 },
    { header: "Bill No.", key: "bill", width: 13 },
    { header: "Table / Token", key: "table", width: 14 },
    { header: "Dish", key: "name", width: 28 },
    { header: "Variant", key: "variant", width: 14 },
    { header: "Add-ons", key: "addons", width: 22 },
    { header: "Qty", key: "qty", width: 6 },
    { header: "Price", key: "price", width: 11, style: { numFmt: money } },
    { header: "Amount", key: "amount", width: 12, style: { numFmt: money } },
    { header: "Note", key: "note", width: 22 },
  ]);
  for (const o of orders) {
    for (const i of o.items) {
      it.addRow({
        date: istDate(o.createdAt),
        time: istTime(o.createdAt),
        order: o.orderNumber,
        bill: o.session.invoice?.invoiceNumber ?? "Not billed",
        table: o.session.table.label,
        name: i.itemName,
        variant: i.variantName ?? "",
        addons: i.addons.map((a) => a.addonName).join(", "),
        qty: i.quantity,
        price: num(i.unitPrice),
        amount: num(i.totalPrice),
        note: i.specialInstruction ?? "",
      });
    }
  }

  // 3. Customers
  const c = sheet("Customers", [
    { header: "Name", key: "name", width: 22 },
    { header: "Phone", key: "phone", width: 13 },
    { header: "Email", key: "email", width: 24 },
    { header: "Visits", key: "visits", width: 8 },
    { header: "Total spend", key: "spend", width: 13, style: { numFmt: money } },
    { header: "First visit", key: "first", width: 12 },
    { header: "Last visit", key: "last", width: 12 },
    { header: "Offers consent", key: "consent", width: 14 },
  ]);
  for (const x of customers) {
    c.addRow({
      name: x.name ?? "",
      phone: x.phone ?? "",
      email: x.email ?? "",
      visits: x.totalOrders,
      spend: num(x.totalSpend),
      first: istDate(x.firstVisit),
      last: istDate(x.lastVisit),
      consent: x.consentGiven ? "Yes" : "No",
    });
  }

  // 4. Menu
  const m = sheet("Menu", [
    { header: "Category", key: "cat", width: 18 },
    { header: "Dish", key: "name", width: 28 },
    { header: "Price", key: "price", width: 10, style: { numFmt: money } },
    { header: "Veg / Non-veg", key: "food", width: 13 },
    { header: "Available", key: "avail", width: 10 },
    { header: "Bestseller", key: "best", width: 10 },
    { header: "Variants", key: "variants", width: 30 },
    { header: "Add-ons", key: "addons", width: 30 },
    { header: "Description", key: "desc", width: 36 },
  ]);
  const opts = (list: { name: string; price: unknown }[]) => list.map((o) => `${o.name} ₹${num(o.price)}`).join(", ");
  for (const cat of categories) {
    for (const i of cat.items) {
      m.addRow({
        cat: cat.name + (cat.isActive ? "" : " (hidden)"),
        name: i.name,
        price: num(i.basePrice),
        food: FOOD[i.foodType] ?? i.foodType,
        avail: i.isAvailable ? "Yes" : "No",
        best: i.isBestseller ? "Yes" : "",
        variants: opts(i.variants),
        addons: opts(i.addons),
        desc: i.description ?? "",
      });
    }
  }

  // 5. Staff (HR) + app logins
  const s = sheet("Staff", [
    { header: "Name", key: "name", width: 22 },
    { header: "Phone", key: "phone", width: 13 },
    { header: "Designation", key: "role", width: 16 },
    { header: "Joining date", key: "join", width: 13 },
    { header: "Salary type", key: "stype", width: 12 },
    { header: "Salary", key: "salary", width: 12, style: { numFmt: money } },
    { header: "Active", key: "active", width: 8 },
  ]);
  for (const x of staff) {
    s.addRow({
      name: x.name,
      phone: x.phone ?? "",
      role: x.designation,
      join: istDate(x.joiningDate),
      stype: x.salaryType,
      salary: num(x.salaryAmount),
      active: x.isActive ? "Yes" : "No",
    });
  }
  const u = sheet("App logins", [
    { header: "Name", key: "name", width: 22 },
    { header: "Email", key: "email", width: 28 },
    { header: "Role", key: "role", width: 11 },
    { header: "Branch", key: "branch", width: 18 },
    { header: "Active", key: "active", width: 8 },
    { header: "Added on", key: "added", width: 12 },
  ]);
  for (const x of users) {
    u.addRow({
      name: x.user.name ?? "",
      email: x.user.email,
      role: x.role,
      branch: (x.outletId && branchNames.get(x.outletId)) || "All branches",
      active: x.isActive ? "Yes" : "No",
      added: istDate(x.createdAt),
    });
  }

  // 6. Stock
  const st = sheet("Stock", [
    { header: "Item", key: "name", width: 24 },
    { header: "Category", key: "cat", width: 16 },
    { header: "Unit", key: "unit", width: 8 },
    { header: "In stock", key: "qty", width: 10 },
    { header: "Low stock alert at", key: "low", width: 17 },
    { header: "Avg cost / unit", key: "cost", width: 14, style: { numFmt: money } },
    { header: "Stock value", key: "value", width: 13, style: { numFmt: money } },
    { header: "Active", key: "active", width: 8 },
  ]);
  for (const x of stock) {
    st.addRow({
      name: x.name,
      cat: x.category ?? "",
      unit: x.unit,
      qty: num(x.currentQty),
      low: num(x.lowStockLevel),
      cost: num(x.avgCost),
      value: Math.round(num(x.currentQty) * num(x.avgCost) * 100) / 100,
      active: x.isActive ? "Yes" : "No",
    });
  }

  // 7. Reservations + waitlist
  const r = sheet("Reservations", [
    { header: "Type", key: "type", width: 12 },
    { header: "Date", key: "date", width: 12 },
    { header: "Time", key: "time", width: 8 },
    { header: "Name", key: "name", width: 20 },
    { header: "Phone", key: "phone", width: 13 },
    { header: "Guests", key: "party", width: 8 },
    { header: "Table", key: "table", width: 10 },
    { header: "Status", key: "status", width: 11 },
    { header: "Note", key: "note", width: 28 },
  ]);
  for (const x of bookings) {
    r.addRow({
      type: x.type === "WAITLIST" ? "Waitlist" : "Reservation",
      date: istDate(x.time),
      time: istTime(x.time),
      name: x.name,
      phone: x.phone ?? "",
      party: x.partySize,
      table: (x.tableId && tableLabels.get(x.tableId)) ?? "",
      status: RES_STATUS[x.status] ?? x.status,
      note: x.note ?? "",
    });
  }

  return { buffer: await wb.xlsx.writeBuffer(), name: restaurant?.name ?? "restaurant" };
}
