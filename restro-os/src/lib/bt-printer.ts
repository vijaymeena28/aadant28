"use client";

// Bluetooth thermal printer (58mm / 80mm, ESC/POS) — Chrome / Edge (Android, Windows, Mac). iPhone Safari nahi.
// Connection sirf isi tab mein rehta hai (dashboard SPA hai, page badalne pe bhi chalta rehta hai);
// reload ke baad "Connect printer" dobara dabana padta hai — browser ka niyam.

import { kotByStation } from "@/lib/kitchen-stations";

// Aam BLE printers ke service / characteristic (Xprinter, Rongta, GOOJPRT, MTP, Epson TM-m30 waghera)

const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
];

export const PRINTER_EVENT = "restroos:printer";
const SETTINGS_KEY = "restroos:printer";

export type PrinterSettings = { width: 58 | 80; autoKot: boolean; autoBill: boolean };
const DEFAULTS: PrinterSettings = { width: 58, autoKot: false, autoBill: true };

// Web Bluetooth ke types (TS lib mein nahi) — sirf jo chahiye
type Char = { properties: { write: boolean; writeWithoutResponse: boolean }; writeValueWithoutResponse?: (b: BufferSource) => Promise<void>; writeValue: (b: BufferSource) => Promise<void> };
type Device = { name?: string; gatt?: { connected: boolean; connect: () => Promise<Server>; disconnect: () => void }; addEventListener: (t: string, f: () => void) => void };
type Server = { getPrimaryServices: () => Promise<{ getCharacteristics: () => Promise<Char[]> }[]> };

let device: Device | null = null;
let characteristic: Char | null = null;

export function printerSupported() {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export function printerName() {
  return device?.gatt?.connected ? device.name || "Printer" : null;
}

export function getPrinterSettings(): PrinterSettings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
}

export function savePrinterSettings(s: PrinterSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
  window.dispatchEvent(new Event(PRINTER_EVENT));
}

// User ke click se hi (browser ka niyam) — printer list khulti hai
export async function connectPrinter() {
  const bt = (navigator as unknown as { bluetooth: { requestDevice: (o: unknown) => Promise<Device> } }).bluetooth;
  const d = await bt.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICES });
  const server = await d.gatt!.connect();
  const services = await server.getPrimaryServices();
  let found: Char | null = null;
  for (const s of services) {
    const chars = await s.getCharacteristics().catch(() => [] as Char[]);
    found = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write) ?? null;
    if (found) break;
  }
  if (!found) {
    d.gatt?.disconnect();
    throw new Error("This device does not accept print data. Is it a Bluetooth (BLE) thermal printer?");
  }
  device = d;
  characteristic = found;
  d.addEventListener("gattserverdisconnected", () => {
    characteristic = null;
    window.dispatchEvent(new Event(PRINTER_EVENT));
  });
  window.dispatchEvent(new Event(PRINTER_EVENT));
  return d.name || "Printer";
}

export function disconnectPrinter() {
  device?.gatt?.disconnect();
  device = null;
  characteristic = null;
  window.dispatchEvent(new Event(PRINTER_EVENT));
}

// Chhote tukdon mein bhejo — BLE ek baar mein ~180 byte hi leta hai
async function send(bytes: Uint8Array) {
  if (!characteristic || !device?.gatt?.connected) throw new Error("Printer is not connected");
  const c = characteristic;
  for (let i = 0; i < bytes.length; i += 180) {
    const part = bytes.slice(i, i + 180);
    if (c.properties.writeWithoutResponse && c.writeValueWithoutResponse) await c.writeValueWithoutResponse(part);
    else await c.writeValue(part);
  }
}

// ---------- ESC/POS ----------
const ESC = 0x1b;
const GS = 0x1d;

class Receipt {
  private out: number[] = [ESC, 0x40]; // reset
  constructor(public cols: number) {}
  private raw(...b: number[]) {
    this.out.push(...b);
    return this;
  }
  // ASCII hi — ₹ / Hindi printer pe kachra chhapte hain
  text(s: string) {
    const clean = s.replace(/₹/g, "Rs.").replace(/[^\x20-\x7E\n]/g, "");
    for (const ch of clean) this.out.push(ch.charCodeAt(0));
    return this;
  }
  line(s = "") {
    return this.text(s + "\n");
  }
  align(a: "left" | "center" | "right") {
    return this.raw(ESC, 0x61, a === "left" ? 0 : a === "center" ? 1 : 2);
  }
  bold(on: boolean) {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }
  big(on: boolean) {
    return this.raw(GS, 0x21, on ? 0x11 : 0x00);
  }
  rule(ch = "-") {
    return this.line(ch.repeat(this.cols));
  }
  // Baayein naam, daayein daam — lamba naam agli line mein
  pair(left: string, right: string) {
    const room = this.cols - right.length - 1;
    const words = left.split(" ");
    const rows: string[] = [];
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > room) {
        if (cur) rows.push(cur);
        cur = w.slice(0, room);
      } else cur = (cur + " " + w).trim();
    }
    rows.push(cur);
    rows.forEach((r, i) => this.line(i === rows.length - 1 ? r.padEnd(room) + " " + right : r));
    return this;
  }
  cut() {
    return this.raw(0x0a, 0x0a, 0x0a, GS, 0x56, 0x01);
  }
  bytes() {
    return new Uint8Array(this.out);
  }
}

const cols = () => (getPrinterSettings().width === 80 ? 48 : 32);
const rs = (n: number) => n.toFixed(2);

// ---------- KOT ----------
type KotData = {
  kotNumber: number;
  orderNumber: number;
  tableLabel: string;
  time: string;
  customerName: string | null;
  instructions: string | null;
  items: { name: string; variant: string | null; qty: number; addons: string[]; instruction: string | null; parts?: string | null; station?: string | null }[];
  // Offline order — KOT/order number abhi nahi, "OFF-3" chhapo
  offlineNo?: string;
  // Kitchen station ki parchi — upar bada naam ("BAR")
  station?: string;
};


export async function printKotBt(k: KotData) {
  const r = new Receipt(cols());
  const place = /^(Parcel|Delivery|Zomato|Swiggy) (#\d+|OFF-\d+)$/.test(k.tableLabel) ? k.tableLabel : `Table ${k.tableLabel}`;
  r.align("center").bold(true).line(k.station ? `KOT - ${k.station.toUpperCase()}` : "KOT").big(true).line(place).big(false).bold(false);
  r.line(k.offlineNo ? `${k.offlineNo} (offline)` : `KOT #${k.kotNumber} | Order #${k.orderNumber}`).line(k.time);
  if (k.customerName) r.line(k.customerName);
  r.align("left").rule();
  for (const i of k.items) {
    r.bold(true).line(`${i.qty} x ${i.name}${i.variant ? ` (${i.variant})` : ""}`).bold(false);
    if (i.parts) r.line(`   ${i.parts}`);
    if (i.addons.length) r.line(`   + ${i.addons.join(", ")}`);
    if (i.instruction) r.line(`   * ${i.instruction}`);
  }
  if (k.instructions) r.rule().bold(true).line(`Note: ${k.instructions}`).bold(false);
  r.rule().cut();
  await send(r.bytes());
}

// ---------- Bill (/api/billing?sessionId= ka data) ----------
type BillData = {
  tableLabel: string;
  customerName: string | null;
  deliveryAddress?: string | null;
  items: { name: string; variant: string | null; addons: string[]; quantity: number; total: number }[];
  invoice: null | { invoiceNumber: string; createdAt: string; subtotal: number; discount: number; serviceCharge: number; deliveryCharge?: number; taxAmount: number; taxPercent: number; taxLabel: string; total: number; paidOnline: number; paymentLabel?: string; restaurantName: string; restaurantAddr: string | null; restaurantGst: string | null };
  draft: null | { subtotal: number; discount: number; serviceCharge: number; deliveryCharge?: number; taxAmount: number; total: number; due: number; paidOnline: number };
  restaurant: { name: string; address: string | null; city: string | null; phone: string | null; gstNumber: string | null; taxLabel: string; taxPercent: number };
};

export async function printBillBt(b: BillData) {
  const r = new Receipt(cols());
  const inv = b.invoice;
  const a = inv ?? b.draft!;
  const name = inv?.restaurantName ?? b.restaurant.name;
  const addr = inv ? inv.restaurantAddr : [b.restaurant.address, b.restaurant.city].filter(Boolean).join(", ");
  const gst = inv?.restaurantGst ?? b.restaurant.gstNumber;
  const taxLabel = inv?.taxLabel ?? b.restaurant.taxLabel;
  const taxPercent = inv?.taxPercent ?? b.restaurant.taxPercent;
  r.align("center").bold(true).big(true).line(name).big(false).bold(false);
  if (addr) r.line(addr);
  if (b.restaurant.phone) r.line(`Ph: ${b.restaurant.phone}`);
  if (gst) r.line(`GSTIN: ${gst}`);
  r.align("left").rule();
  const place = /^(Parcel|Delivery|Zomato|Swiggy) (#\d+|OFF-\d+)$/.test(b.tableLabel) ? b.tableLabel : `Table: ${b.tableLabel}`;
  r.pair(inv ? `Bill: ${inv.invoiceNumber}` : "Bill (unpaid)", place);
  r.line(new Date(inv?.createdAt ?? Date.now()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }));
  if (b.customerName) r.line(`Customer: ${b.customerName}`);
  if (b.deliveryAddress) r.line(`Deliver to: ${b.deliveryAddress}`);
  r.rule();
  for (const i of b.items) r.pair(`${i.quantity} x ${i.name}${i.variant ? ` (${i.variant})` : ""}`, rs(i.total));
  r.rule();
  r.pair("Subtotal", rs(a.subtotal));
  if (a.discount > 0) r.pair("Discount", `-${rs(a.discount)}`);
  if (a.serviceCharge > 0) r.pair("Service charge", rs(a.serviceCharge));
  if ((a.deliveryCharge ?? 0) > 0) r.pair("Delivery charge", rs(a.deliveryCharge ?? 0));
  if (a.taxAmount > 0) {
    // Paise ka farak SGST mein — dono milke poora tax
    const cgst = Math.round((a.taxAmount / 2) * 100) / 100;
    r.pair(`C${taxLabel} ${taxPercent / 2}%`, rs(cgst));
    r.pair(`S${taxLabel} ${taxPercent / 2}%`, rs(a.taxAmount - cgst));
  }
  r.rule().bold(true).pair("TOTAL", `Rs.${rs(a.total)}`).bold(false);
  if (inv) r.line(`Paid: ${inv.paymentLabel ?? ""}`);
  else if (b.draft && b.draft.paidOnline > 0) r.pair("Amount due", rs(b.draft.due));
  r.align("center").line().line("Thank you! Visit again").cut();
  await send(r.bytes());
}

export async function printTestBt() {
  const r = new Receipt(cols());
  r.align("center").bold(true).big(true).line("AADANT28").big(false).bold(false).line("Printer connected").rule().line(`Paper: ${getPrinterSettings().width}mm`).cut();
  await send(r.bytes());
}

// ---------- Dashboard se ek call ----------
// Printer juda ho toh seedha Bluetooth se; warna purana print page (naya tab). fallback=false — apne aap wala print, tab mat kholo
// station — sirf us station ki parchi; na ho toh har station ki alag parchi (ek hi station ho toh ek)
export async function printKot(orderId: string, fallback = true, station?: string) {
  if (printerName()) {
    try {
      const res = await fetch(`/api/print/kot?orderId=${orderId}`);
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Could not load the KOT");
      const k = j.data as KotData;
      const groups = kotByStation(k.items).filter(([s]) => station === undefined || s === station);
      if (groups.length <= 1 && !groups[0]?.[0]) await printKotBt({ ...k, items: groups[0]?.[1] ?? k.items });
      else for (const [s, items] of groups) await printKotBt({ ...k, items, station: s || "Kitchen" });
      return true;
    } catch (e) {
      console.error("BT KOT print failed", e);
    }
  }
  if (!fallback) return false;
  window.open(`/print/kot/${orderId}${station !== undefined ? `?station=${encodeURIComponent(station || "-")}` : ""}`, "_blank");
  return false;
}

export async function printBill(sessionId: string, discount = 0) {
  if (printerName()) {
    try {
      const res = await fetch(`/api/billing?sessionId=${sessionId}${discount > 0 ? `&discount=${discount}` : ""}`);
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Could not load the bill");
      await printBillBt(j.data);
      return true;
    } catch (e) {
      console.error("BT bill print failed", e);
    }
  }
  window.open(`/print/bill/${sessionId}?autoprint=1${discount > 0 ? `&discount=${discount}` : ""}`, "_blank");
  return false;
}
