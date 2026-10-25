"use client";

// Offline order ka KOT / bill — server se kuch nahi chahiye. Bluetooth printer juda ho toh usi se,
// warna browser ka print (naya window, isi device ka data).
import { printBillBt, printKotBt, printerName } from "@/lib/bt-printer";
import { offlineBill, type OfflineOrder, type PayMethod } from "@/lib/offline-queue";

const PAY_LABEL: Record<PayMethod, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const rs = (n: number) => `₹${n.toFixed(2)}`;
const time = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" });

function printHtml(title: string, body: string) {
  const w = window.open("", "_blank", "width=380,height=640");
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;width:72mm;margin:0 auto;padding:8px;color:#000}
h1,h2{text-align:center;margin:4px 0}h1{font-size:18px}h2{font-size:15px}.c{text-align:center}.row{display:flex;justify-content:space-between;gap:8px}
hr{border:0;border-top:1px dashed #000;margin:6px 0}.b{font-weight:bold}.s{font-size:11px}@media print{@page{margin:4mm}}</style></head>
<body>${body}<script>window.onload=function(){window.print();}</script></body></html>`);
  w.document.close();
  return true;
}

export async function printOfflineKot(o: OfflineOrder) {
  if (printerName()) {
    try {
      await printKotBt({
        kotNumber: 0,
        orderNumber: 0,
        tableLabel: o.label,
        time: time(o.createdAt),
        customerName: o.customerName,
        instructions: o.instruction,
        items: o.lines.map((l) => ({ name: l.name, variant: l.variant, qty: l.quantity, addons: l.addons, instruction: l.note })),
        offlineNo: o.localNo,
      });
      return true;
    } catch (e) {
      console.error("Offline BT KOT failed", e);
    }
  }
  const items = o.lines
    .map(
      (l) =>
        `<div class="b">${l.quantity} x ${esc(l.name)}${l.variant ? ` (${esc(l.variant)})` : ""}</div>` +
        (l.addons.length ? `<div class="s">&nbsp;&nbsp;+ ${esc(l.addons.join(", "))}</div>` : "") +
        (l.note ? `<div class="s">&nbsp;&nbsp;* ${esc(l.note)}</div>` : "")
    )
    .join("");
  return printHtml(
    `KOT ${o.localNo}`,
    `<h2>KOT (offline)</h2><h1>${esc(o.mode === "DINE_IN" ? `Table ${o.label}` : o.label)}</h1>
<p class="c">${esc(o.localNo)} · ${esc(time(o.createdAt))}${o.customerName ? `<br>${esc(o.customerName)}` : ""}</p><hr>${items}
${o.instruction ? `<hr><div class="b">Note: ${esc(o.instruction)}</div>` : ""}<hr>`
  );
}

// Provisional bill — GST bill number net aane pe (sync) milta hai
export async function printOfflineBill(orders: OfflineOrder[], method: PayMethod) {
  const first = orders[0];
  const bill = offlineBill(orders);
  const lines = orders.flatMap((o) => o.lines);
  const r = first.restaurant;
  const billNo = `${orders[orders.length - 1].localNo} (provisional)`;
  if (printerName()) {
    try {
      await printBillBt({
        tableLabel: first.label,
        customerName: first.customerName,
        deliveryAddress: first.deliveryAddress,
        items: lines.map((l) => ({ name: l.name, variant: l.variant, addons: l.addons, quantity: l.quantity, total: l.total })),
        invoice: {
          invoiceNumber: billNo,
          createdAt: new Date().toISOString(),
          subtotal: bill.subtotal,
          discount: 0,
          serviceCharge: bill.serviceCharge,
          deliveryCharge: bill.deliveryCharge,
          taxAmount: bill.taxAmount,
          taxPercent: first.taxPercent,
          taxLabel: first.taxLabel,
          total: bill.total,
          paidOnline: 0,
          paymentLabel: PAY_LABEL[method],
          restaurantName: r.name,
          restaurantAddr: [r.address, r.city].filter(Boolean).join(", ") || null,
          restaurantGst: r.gstNumber,
        },
        draft: null,
        restaurant: { ...r, taxLabel: first.taxLabel, taxPercent: first.taxPercent },
      });
      return true;
    } catch (e) {
      console.error("Offline BT bill failed", e);
    }
  }
  const row = (a: string, b: string, cls = "") => `<div class="row ${cls}"><span>${a}</span><span>${b}</span></div>`;
  const half = Math.round((bill.taxAmount / 2) * 100) / 100;
  return printHtml(
    `Bill ${billNo}`,
    `<h1>${esc(r.name)}</h1><p class="c s">${esc([r.address, r.city].filter(Boolean).join(", "))}${r.phone ? `<br>Ph: ${esc(r.phone)}` : ""}${r.gstNumber ? `<br>GSTIN: ${esc(r.gstNumber)}` : ""}</p><hr>
${row(`Bill: ${esc(billNo)}`, esc(first.mode === "DINE_IN" ? `Table ${first.label}` : first.label))}
<div class="s">${esc(time(new Date().toISOString()))}</div>${first.customerName ? `<div class="s">Customer: ${esc(first.customerName)}</div>` : ""}
${first.deliveryAddress ? `<div class="s">Deliver to: ${esc(first.deliveryAddress)}</div>` : ""}<hr>
${lines.map((l) => row(`${l.quantity} x ${esc(l.name)}${l.variant ? ` (${esc(l.variant)})` : ""}`, l.total.toFixed(2))).join("")}<hr>
${row("Subtotal", bill.subtotal.toFixed(2))}${bill.serviceCharge > 0 ? row("Service charge", bill.serviceCharge.toFixed(2)) : ""}
${bill.deliveryCharge > 0 ? row("Delivery charge", bill.deliveryCharge.toFixed(2)) : ""}
${bill.taxAmount > 0 ? row(`C${esc(first.taxLabel)} ${first.taxPercent / 2}%`, half.toFixed(2)) + row(`S${esc(first.taxLabel)} ${first.taxPercent / 2}%`, (bill.taxAmount - half).toFixed(2)) : ""}
<hr>${row("TOTAL", rs(bill.total), "b")}<div>Paid: ${PAY_LABEL[method]}</div>
<p class="c s">Provisional bill — final GST bill number is issued when the system is back online.</p><p class="c">Thank you! Visit again</p>`
  );
}
