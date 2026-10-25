"use client";

// Offline billing — net na ho tab order (aur parcel/khaali table ka bill) isi device pe save.
// Net aate hi ek-ek karke server pe: pehle orders (clientRef se duplicate nahi banta), phir unka settle.
// localStorage mein — thoda sa data, aur page reload / browser band hone pe bhi bacha rehta hai.

const KEY = "restroos:outbox";
const SEQ_KEY = "restroos:offline-seq";
const POS_KEY = "restroos:pos-cache";
export const OUTBOX_EVENT = "restroos:outbox";
// Offline order save hua — OfflineBar "KOT / Bill" wala dialog dikhata hai
export const OFFLINE_SAVED_EVENT = "restroos:offline-saved";

export type PayMethod = "CASH" | "UPI" | "CARD" | "OTHER";

export interface OfflineLine {
  name: string;
  variant: string | null;
  addons: string[];
  quantity: number;
  note: string | null;
  total: number;
}

export interface OfflineOrder {
  kind: "order";
  ref: string;
  // "OFF-3" — kitchen / customer ke liye number, asli number sync ke baad
  localNo: string;
  createdAt: string;
  // Dine-in: tableId; parcel/delivery: apna ref (har parcel alag bill)
  billKey: string;
  // Table pe server pe pehle se bill chal raha tha — offline settle nahi (purane items yahan nahi)
  tableWasBusy: boolean;
  label: string;
  mode: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  customerName: string | null;
  deliveryAddress: string | null;
  instruction: string | null;
  lines: OfflineLine[];
  subtotal: number;
  deliveryCharge: number;
  taxPercent: number;
  taxLabel: string;
  serviceChargePercent: number;
  restaurant: { name: string; address: string | null; city: string | null; phone: string | null; gstNumber: string | null };
  body: Record<string, unknown>;
  status: "pending" | "failed";
  error?: string;
  // Sync ho gaya (settle baaki ho toh yahin rukta hai) — session id settle ke kaam aata hai
  sessionId?: string;
  orderNumber?: number;
}

export interface OfflineSettle {
  kind: "settle";
  ref: string;
  billKey: string;
  orderRefs: string[];
  localNo: string;
  createdAt: string;
  paymentMethod: PayMethod;
  total: number;
  status: "pending" | "failed";
  error?: string;
}

export type OutboxItem = OfflineOrder | OfflineSettle;

function read(): OutboxItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function write(items: OutboxItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {}
  window.dispatchEvent(new Event(OUTBOX_EVENT));
}

export const getOutbox = read;

// Kitne kaam baaki (sync ho chuke orders jo sirf settle ke liye ruke hain — wo nahi gine)
export function pendingCount(items = read()) {
  return items.filter((i) => !(i.kind === "order" && i.sessionId)).length;
}

export function newRef() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function nextLocalNo() {
  let n = 1;
  try {
    n = (parseInt(localStorage.getItem(SEQ_KEY) || "0", 10) || 0) + 1;
    localStorage.setItem(SEQ_KEY, String(n));
  } catch {}
  return `OFF-${n}`;
}

export function queueOrder(o: Omit<OfflineOrder, "kind" | "status">) {
  const item: OfflineOrder = { ...o, kind: "order", status: "pending" };
  write([...read(), item]);
  window.dispatchEvent(new CustomEvent(OFFLINE_SAVED_EVENT, { detail: item.ref }));
  return item;
}

// Bill ka hisaab — server (billing computeBill) jaisa: service charge, phir GST sab pe
export function offlineBill(orders: OfflineOrder[]) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const first = orders[0];
  const subtotal = r2(orders.reduce((a, o) => a + o.subtotal, 0));
  const delivery = r2(orders.reduce((a, o) => a + o.deliveryCharge, 0));
  const serviceCharge = r2((subtotal * (first?.serviceChargePercent ?? 0)) / 100);
  const taxAmount = r2(((subtotal + serviceCharge + delivery) * (first?.taxPercent ?? 0)) / 100);
  return { subtotal, serviceCharge, deliveryCharge: delivery, taxAmount, total: r2(subtotal + serviceCharge + delivery + taxAmount) };
}

// Is bill (table / parcel) ke offline orders jinka settle abhi queue mein nahi
export function openOrders(billKey: string, items = read()) {
  const settled = new Set(items.flatMap((i) => (i.kind === "settle" ? i.orderRefs : [])));
  return items.filter((i): i is OfflineOrder => i.kind === "order" && i.billKey === billKey && !settled.has(i.ref));
}

// Offline bills jo abhi settle nahi hue (panel mein "Bill" button)
export function openBills(items = read()) {
  const keys = new Map<string, OfflineOrder[]>();
  for (const o of items) {
    if (o.kind !== "order") continue;
    const list = openOrders(o.billKey, items);
    if (list.length && !keys.has(o.billKey)) keys.set(o.billKey, list);
  }
  return [...keys.values()];
}

export function queueSettle(billKey: string, paymentMethod: PayMethod) {
  const items = read();
  const orders = openOrders(billKey, items);
  if (!orders.length) return null;
  const settle: OfflineSettle = {
    kind: "settle",
    ref: newRef(),
    billKey,
    orderRefs: orders.map((o) => o.ref),
    localNo: orders[orders.length - 1].localNo,
    createdAt: new Date().toISOString(),
    paymentMethod,
    total: offlineBill(orders).total,
    status: "pending",
  };
  write([...items, settle]);
  return { settle, orders };
}

// Galat / atka hua kaam hatao (staff ne haath se Billing mein kar liya)
export function discardItem(ref: string) {
  const items = read();
  const gone = items.find((i) => i.ref === ref);
  write(
    items.filter((i) => {
      if (i.ref === ref) return false;
      // Order hata toh uska settle bhi
      if (gone?.kind === "order" && i.kind === "settle" && i.orderRefs.includes(ref)) return false;
      return true;
    })
  );
}

export function retryFailed() {
  write(read().map((i) => (i.status === "failed" ? { ...i, status: "pending", error: undefined } : i)));
}

// ---------- POS (menu + tables) ka copy — offline New Order isi se chalta hai ----------
export function savePosCache(data: unknown) {
  try {
    localStorage.setItem(POS_KEY, JSON.stringify({ at: Date.now(), data }));
  } catch {}
}

export function loadPosCache<T>(): { at: number; data: T } | null {
  try {
    return JSON.parse(localStorage.getItem(POS_KEY) || "null");
  } catch {
    return null;
  }
}

// ---------- Sync ----------
export type SyncResult = "done" | "offline" | "login" | "partial";

let running: Promise<SyncResult> | null = null;

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json: json as { success?: boolean; error?: string; data?: { sessionId?: string; orderNumber?: number } } };
}

function update(ref: string, patch: Partial<OfflineOrder> | Partial<OfflineSettle>) {
  write(read().map((i) => (i.ref === ref ? ({ ...i, ...patch } as OutboxItem) : i)));
}

function remove(refs: string[]) {
  write(read().filter((i) => !refs.includes(i.ref)));
}

// Sync ho chuke orders jinka settle nahi aana (dine-in, abhi khaana chal raha) — server pe pahunch gaye, ab yahan kaam nahi.
// Par jab tak table ka settle offline mein ho sakta hai, rakho — "khule bill" wala order turant mat hatao.
function dropDone() {
  const items = read();
  const settledRefs = new Set(items.flatMap((i) => (i.kind === "settle" ? i.orderRefs : [])));
  write(items.filter((i) => !(i.kind === "order" && i.sessionId && !settledRefs.has(i.ref) && navigator.onLine)));
}

async function runSync(): Promise<SyncResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "offline";
  let partial = false;

  // 1. Orders — jis kram mein liye the
  for (const o of read()) {
    if (o.kind !== "order" || o.status !== "pending" || o.sessionId) continue;
    let r;
    try {
      r = await post("/api/orders", { ...o.body, clientRef: o.ref, offlineAt: o.createdAt });
    } catch {
      return "offline";
    }
    if (r.status === 401 || r.status === 403) return "login";
    if (r.status >= 500) return "partial";
    if (!r.json.success || !r.json.data?.sessionId) {
      update(o.ref, { status: "failed", error: r.json.error || "Could not send this order" });
      partial = true;
      continue;
    }
    update(o.ref, { sessionId: r.json.data.sessionId, orderNumber: r.json.data.orderNumber });
  }

  // 2. Settle — jab is bill ke saare orders server pe pahunch jaayein
  for (const s of read()) {
    if (s.kind !== "settle" || s.status !== "pending") continue;
    const orders = read().filter((i): i is OfflineOrder => i.kind === "order" && s.orderRefs.includes(i.ref));
    if (orders.some((o) => o.status === "failed")) {
      update(s.ref, { status: "failed", error: "An order in this bill could not be sent" });
      partial = true;
      continue;
    }
    const sessionId = orders.find((o) => o.sessionId)?.sessionId;
    if (!sessionId || orders.some((o) => !o.sessionId)) continue;
    // Server ka bill offline bill se alag (table pe pehle ka bill, offer waghera) — apne aap settle mat karo
    try {
      const res = await fetch(`/api/billing?sessionId=${sessionId}`);
      const j = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) return "login";
      const due = j?.data?.draft?.due;
      if (j?.success && typeof due === "number" && Math.abs(due - s.total) > 1) {
        update(s.ref, {
          status: "failed",
          error: `Bill is ₹${due.toFixed(2)} on the server but ₹${s.total.toFixed(2)} was collected offline — please settle it from Billing`,
        });
        partial = true;
        continue;
      }
    } catch {
      return "offline";
    }
    let r;
    try {
      r = await post("/api/billing", { sessionId, paymentMethod: s.paymentMethod, markServed: true, offlineAt: s.createdAt, notes: `Offline bill ${s.localNo}` });
    } catch {
      return "offline";
    }
    if (r.status === 401 || r.status === 403) return "login";
    if (r.status >= 500) return "partial";
    // 409 — kisi ne Billing se pehle hi settle kar diya, kaam ho chuka
    if (r.json.success || r.status === 409) {
      remove([s.ref, ...s.orderRefs]);
    } else {
      update(s.ref, { status: "failed", error: r.json.error || "Could not settle this bill" });
      partial = true;
    }
  }

  dropDone();
  return partial ? "partial" : "done";
}

// Ek tab mein ek hi sync; kai tab khule hon toh browser lock (jahan mile)
export function syncOutbox(): Promise<SyncResult> {
  if (running) return running;
  const locks = (navigator as unknown as { locks?: { request: (n: string, f: () => Promise<SyncResult>) => Promise<SyncResult> } }).locks;
  running = (locks ? locks.request("restroos-outbox", runSync) : runSync()).finally(() => {
    running = null;
  });
  return running;
}

// ---------- Logout ----------
// Offline orders abhi bheje nahi gaye — logout pe khone ka darr (login wapas hone tak sync nahi hota).
// Haan bole toh pages ki offline copy bhi hatao (agla user pichle ka dashboard na dekhe).
export async function beforeLogout(): Promise<boolean> {
  const n = pendingCount();
  if (n > 0) {
    const { confirmDialog } = await import("@/components/dialogs");
    const ok = await confirmDialog(
      `${n} offline order/bill${n > 1 ? "s are" : " is"} not sent to the server yet. They stay on this device and are sent after you log in again here. Log out anyway?`,
      { confirmLabel: "Log out", danger: true }
    );
    if (!ok) return false;
  }
  try {
    await caches.delete("restroos-pages-v1");
  } catch {}
  return true;
}

// ---------- Offline ke liye pehle se taiyari ----------
// Net rehte hi New Order page aur app ki files (JS/CSS) is device pe — taaki net jaane ke baad reload pe bhi khule.
// Har tab mein ek baar; jinke paas order lene ka haq nahi unke liye page redirect hota hai, copy nahi banti.
export async function warmOfflineCache() {
  try {
    if (!("caches" in window) || !navigator.onLine || sessionStorage.getItem("restroos:warm")) return;
    sessionStorage.setItem("restroos:warm", "1");
    const files = new Set(
      performance
        .getEntriesByType("resource")
        .map((e) => new URL(e.name))
        .filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/"))
        .map((u) => u.href)
    );
    const res = await fetch("/dashboard/orders/new", { credentials: "same-origin" });
    if (res.ok && !res.redirected) {
      const html = await res.clone().text();
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)]+/g)) files.add(new URL(m[0].replace(/\u0026/g, "&"), location.origin).href);
      const pages = await caches.open("restroos-pages-v1");
      await pages.put(`${location.origin}/dashboard/orders/new`, res);
    }
    const stat = await caches.open("restroos-static-v1");
    const missing: string[] = [];
    for (const f of files) if (!(await stat.match(f))) missing.push(f);
    // Ek file na mile toh baaki ruke nahi
    await Promise.all(missing.map((f) => stat.add(f).catch(() => {})));
  } catch {}
}
