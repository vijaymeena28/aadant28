"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageSkeleton } from "../../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { ORDERS_CHANGED_EVENT } from "../../order-alerts";
import { Bike, CalendarClock, CloudOff, Package, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { printKot } from "@/lib/bt-printer";
import { OUTBOX_EVENT, getOutbox, loadPosCache, newRef, nextLocalNo, openBills, queueOrder, savePosCache } from "@/lib/offline-queue";

type Mode = "DINE_IN" | "TAKEAWAY" | "DELIVERY";
// Parcel / Delivery ka order kahan se aaya
const SOURCES = [
  { key: "WALK_IN", label: "Walk-in" },
  { key: "PHONE", label: "Phone" },
  { key: "ZOMATO", label: "Zomato" },
  { key: "SWIGGY", label: "Swiggy" },
  { key: "OTHER", label: "Other" },
];

interface Option {
  id: string;
  name: string;
  price: number;
}

interface MenuItem {
  id: string;
  name: string;
  basePrice: number;
  foodType: "VEG" | "NON_VEG" | "EGG";
  isBestseller: boolean;
  variants: Option[];
  addons: Option[];
}

interface Category {
  id: string;
  name: string;
  items: MenuItem[];
}

interface TableRow {
  id: string;
  label: string;
  occupiedSince: string | null;
}

interface PosData {
  taxPercent: number;
  taxLabel: string;
  serviceChargePercent?: number;
  restaurant?: { name: string; address: string | null; city: string | null; phone: string | null; gstNumber: string | null };
  // Table pe aane wali booking (Reservations)
  reservations?: { tableId: string; name: string; time: string; partySize: number }[];
  areas: { id: string; name: string; tables: TableRow[] }[];
  categories: Category[];
}

interface CartLine {
  key: string;
  item: MenuItem;
  variant: Option | null;
  addons: Option[];
  quantity: number;
  note: string;
}

const FOOD_DOT: Record<MenuItem["foodType"], string> = {
  VEG: "border-green-600 after:bg-green-600",
  NON_VEG: "border-red-600 after:bg-red-600",
  EGG: "border-yellow-500 after:bg-yellow-500",
};

function FoodDot({ type }: { type: MenuItem["foodType"] }) {
  return (
    <span
      aria-label={type === "VEG" ? "Veg" : type === "EGG" ? "Egg" : "Non-veg"}
      className={`inline-block w-3.5 h-3.5 border-2 rounded-sm relative shrink-0 after:absolute after:inset-[2px] after:rounded-full ${FOOD_DOT[type]}`}
    />
  );
}

const money = (n: number) => `₹${n.toFixed(n % 1 === 0 ? 0 : 2)}`;
const linePrice = (l: CartLine) =>
  ((l.variant?.price ?? l.item.basePrice) + l.addons.reduce((a, o) => a + o.price, 0)) * l.quantity;

function minutesSince(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

export default function NewOrderPage() {
  // Pichhli baar ka menu / tables (isi tab mein) — page turant dikhe, taaza peeche se aa jaata hai
  const [data, setData] = useState<PosData | null>(() => peekCache<PosData>("pos") ?? null);
  const [loadError, setLoadError] = useState("");
  const [table, setTable] = useState<TableRow | null>(null);
  // Tables page se "+ Order" — pichhla data ho toh table screen dikhne se pehle hi chuni hui (load() taaze data se dobara pakka karta hai).
  // Layout effect: page badalte waqt naya URL render ke baad lagta hai, isliye render mein nahi padh sakte.
  useLayoutEffect(() => {
    const pre = new URLSearchParams(window.location.search).get("table");
    const t = pre && peekCache<PosData>("pos")?.areas.flatMap((x) => x.tables).find((x) => x.id === pre);
    if (t) setTable(t);
  }, []);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState<string>("ALL");
  const [picking, setPicking] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [instruction, setInstruction] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Dine-in (table) / Parcel / Delivery — parcel-delivery pe token apne aap
  const [mode, setMode] = useState<Mode>("DINE_IN");
  const [source, setSource] = useState("WALK_IN");
  const [address, setAddress] = useState("");
  const [deliveryCharge, setDeliveryCharge] = useState("");
  // Net nahi — menu/tables ki pichli copy se kaam (kab ki copy hai)
  const [offlineAt, setOfflineAt] = useState<number | null>(null);
  // Offline orders wali tables (abhi bill nahi hua) — "Busy" dikhao
  const [offlineTables, setOfflineTables] = useState<Set<string>>(new Set());

  useEffect(() => {
    const update = () => setOfflineTables(new Set(openBills(getOutbox()).map((l) => l[0].billKey)));
    update();
    window.addEventListener(OUTBOX_EVENT, update);
    return () => window.removeEventListener(OUTBOX_EVENT, update);
  }, []);

  const load = async () => {
    setLoadError("");
    try {
      let json;
      try {
        const res = await fetch("/api/orders/pos");
        json = await res.json();
        if (json.success) {
          savePosCache(json.data);
          putCache("pos", json.data);
          setOfflineAt(null);
        }
      } catch {
        // Net gaya — pichli copy
        const cached = loadPosCache<PosData>();
        if (!cached) throw new Error("No internet, and this device has no saved menu yet. Open New Order once while online.");
        json = { success: true, data: cached.data };
        setOfflineAt(cached.at);
      }
      if (!json.success) throw new Error(json.error || "Could not load menu");
      setData(json.data);
      // Tables page se "+ Order" — table pehle se chuni hui
      const params = new URLSearchParams(window.location.search);
      const pre = params.get("table");
      // Reservations → "Seat" — customer ka naam/phone saath aata hai
      if (params.get("name")) setCustomerName(params.get("name")!.slice(0, 80));
      if (params.get("phone")) setCustomerPhone(params.get("phone")!.slice(0, 14));
      if (pre) {
        const t = (json.data as PosData).areas.flatMap((a) => a.tables).find((x) => x.id === pre);
        if (t) setTable(t);
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load menu");
    }
  };

  useEffect(() => {
    load();
    // Net wapas — taaza menu / tables
    const onOnline = () => load();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const items = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const cats = activeCat === "ALL" ? data.categories : data.categories.filter((c) => c.id === activeCat);
    const all = cats.flatMap((c) => c.items);
    return q ? all.filter((i) => i.name.toLowerCase().includes(q)) : all;
  }, [data, search, activeCat]);

  const itemCount = cart.reduce((a, l) => a + l.quantity, 0);
  const subtotal = cart.reduce((a, l) => a + linePrice(l), 0);
  const delivery = mode === "DELIVERY" ? Math.max(0, parseFloat(deliveryCharge) || 0) : 0;
  // Delivery charge pe bhi GST (bill jaisa)
  const tax = data ? Math.round((subtotal + delivery) * data.taxPercent) / 100 : 0;

  const addLine = (item: MenuItem, variant: Option | null, addons: Option[]) => {
    const key = [item.id, variant?.id ?? "", ...addons.map((a) => a.id).sort()].join("|");
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { key, item, variant, addons, quantity: 1, note: "" }];
    });
  };

  const tapItem = (item: MenuItem) => {
    if (item.variants.length > 0 || item.addons.length > 0) setPicking(item);
    else addLine(item, null, []);
  };

  const changeQty = (key: string, delta: number) =>
    setCart((prev) =>
      prev.flatMap((l) => {
        if (l.key !== key) return [l];
        const quantity = l.quantity + delta;
        return quantity <= 0 ? [] : [{ ...l, quantity: Math.min(quantity, 50) }];
      })
    );

  const qtyInCart = (itemId: string) => cart.filter((l) => l.item.id === itemId).reduce((a, l) => a + l.quantity, 0);

  const reset = () => {
    setCart([]);
    setTable(null);
    setCustomerName("");
    setCustomerPhone("");
    setInstruction("");
    setCartOpen(false);
    setSearch("");
    setMode("DINE_IN");
    setSource("WALK_IN");
    setAddress("");
    setDeliveryCharge("");
  };

  // Parcel / Delivery — table ki jagah token (server banata hai)
  const startTakeaway = (m: Exclude<Mode, "DINE_IN">) => {
    setMode(m);
    setTable({ id: m, label: m === "DELIVERY" ? "Delivery" : "Parcel", occupiedSince: null });
  };
  // Is table ki agli booking (agar ho)
  const bookingFor = (tableId: string) => data?.reservations?.find((r) => r.tableId === tableId) ?? null;
  const pickTable = async (t: TableRow) => {
    // Khaali table jo jaldi kisi ke liye booked hai — staff ko yaad dilao
    const b = bookingFor(t.id);
    if (b && !t.occupiedSince && new Date(b.time).getTime() - Date.now() < 3600_000 && b.name !== customerName) {
      const ok = await confirmDialog(
        `Table ${t.label} is reserved for ${b.name} (${b.partySize}) at ${new Date(b.time).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}. Use it anyway?`,
        { confirmLabel: "Use table" }
      );
      if (!ok) return;
    }
    setMode("DINE_IN");
    setTable(t);
  };
  // "Table T4" / "Parcel" / "Delivery"
  const placeName = table ? (mode === "DINE_IN" ? `Table ${table.label}` : table.label) : "";

  const submit = async () => {
    if (!table || cart.length === 0 || submitting) return;
    if (mode === "DELIVERY" && !address.trim()) {
      toast.error("Please enter the delivery address");
      return;
    }
    setSubmitting(true);
    // Har order ka apna id — net beech mein toota aur order offline mein gaya, toh server pe do baar nahi banega
    const ref = newRef();
    const body = {
      ...(mode === "DINE_IN"
        ? { tableId: table.id }
        : { takeaway: { type: mode, source, address: mode === "DELIVERY" ? address.trim() : undefined, deliveryCharge: delivery } }),
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.replace(/\D/g, "").slice(-10) || undefined,
      specialInstruction: instruction.trim() || undefined,
      items: cart.map((l) => ({
        menuItemId: l.item.id,
        variantId: l.variant?.id ?? null,
        quantity: l.quantity,
        specialInstruction: l.note.trim() || undefined,
        addons: l.addons.map((a) => ({ addonId: a.id })),
      })),
    };

    // Net nahi — isi device pe save, KOT yahin se, net aate hi server pe
    const saveOffline = () => {
      const localNo = nextLocalNo();
      const tokenName = source === "ZOMATO" ? "Zomato" : source === "SWIGGY" ? "Swiggy" : mode === "DELIVERY" ? "Delivery" : "Parcel";
      const billKey = mode === "DINE_IN" ? table.id : ref;
      const earlier = openBills(getOutbox()).find((l) => l[0].billKey === billKey)?.[0];
      queueOrder({
        ref,
        localNo,
        createdAt: new Date().toISOString(),
        billKey,
        tableWasBusy: earlier ? earlier.tableWasBusy : mode === "DINE_IN" && !!table.occupiedSince,
        label: mode === "DINE_IN" ? table.label : `${tokenName} ${localNo}`,
        mode,
        customerName: customerName.trim() || null,
        deliveryAddress: mode === "DELIVERY" ? address.trim() : null,
        instruction: instruction.trim() || null,
        lines: cart.map((l) => ({
          name: l.item.name,
          variant: l.variant?.name ?? null,
          addons: l.addons.map((a) => a.name),
          quantity: l.quantity,
          note: l.note.trim() || null,
          total: Math.round(linePrice(l) * 100) / 100,
        })),
        subtotal: Math.round(subtotal * 100) / 100,
        deliveryCharge: delivery,
        taxPercent: data!.taxPercent,
        taxLabel: data!.taxLabel,
        serviceChargePercent: data!.serviceChargePercent ?? 0,
        restaurant: data!.restaurant ?? { name: "", address: null, city: null, phone: null, gstNumber: null },
        body,
      });
      reset();
    };

    if (!navigator.onLine) {
      saveOffline();
      setSubmitting(false);
      return;
    }
    try {
      let res: Response;
      try {
        res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, clientRef: ref }),
        });
      } catch {
        // Bheja par jawab nahi aaya — offline mein, sync pe wahi id (dobara nahi banega)
        saveOffline();
        return;
      }
      const json = await res.json();
      if (!json.success) {
        toast.error(json.error || "Could not place the order");
        return;
      }
      const { orderId, orderNumber, tableLabel } = json.data;
      toast.success(`Order #${orderNumber} sent to kitchen — ${tableLabel}`, {
        action: { label: "Print KOT", onClick: () => printKot(orderId) },
        duration: 8000,
      });
      window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT));
      reset();
      load();
    } catch {
      toast.error("Something went wrong — the order was not sent. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="bg-white rounded-xl border p-8 text-center max-w-md mx-auto">
        <p className="text-gray-600 mb-4">{loadError}</p>
        <button onClick={load} className="px-5 py-2.5 rounded-lg bg-[#1E6FD9] text-white font-medium">
          Try again
        </button>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const offlineNote = offlineAt && (
    <div role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3 flex items-start gap-2">
      <CloudOff className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        <b>Offline mode.</b> Menu saved at {new Date(offlineAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}. Orders are saved on this device, KOT and bill print from here, and everything is sent to the server when the internet is back.
      </span>
    </div>
  );

  // Step 1 — table chuno
  if (!table) {
    const noTables = data.areas.every((a) => a.tables.length === 0);
    return (
      <div>
        <h1 className="text-2xl font-bold mb-1">New Order</h1>
        <p className="text-gray-500 text-sm mb-4">Pick a table, or take a parcel / delivery order. Busy tables add to the running bill.</p>
        {offlineNote}
        <div className="grid grid-cols-2 gap-3 mb-6 max-w-md">
          <button onClick={() => startTakeaway("TAKEAWAY")} className="min-h-[64px] rounded-xl border-2 border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold flex items-center justify-center gap-2 hover:border-emerald-500 active:scale-95 transition">
            <Package className="w-5 h-5" aria-hidden="true" /> Parcel / Takeaway
          </button>
          <button onClick={() => startTakeaway("DELIVERY")} className="min-h-[64px] rounded-xl border-2 border-violet-300 bg-violet-50 text-violet-900 font-semibold flex items-center justify-center gap-2 hover:border-violet-500 active:scale-95 transition">
            <Bike className="w-5 h-5" aria-hidden="true" /> Delivery
          </button>
        </div>
        {noTables ? (
          <div className="bg-white rounded-xl border p-8 text-center">
            <p className="text-gray-600 mb-4">No tables yet.</p>
            <Link href="/dashboard/tables" className="text-[#1E6FD9] font-medium">Add tables →</Link>
          </div>
        ) : (
          data.areas
            .filter((a) => a.tables.length > 0)
            .map((area) => (
              <div key={area.id} className="mb-6">
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">{area.name}</h2>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                  {area.tables.map((t) => {
                    const offline = offlineTables.has(t.id);
                    const booked = bookingFor(t.id);
                    return (
                      <button
                        key={t.id}
                        onClick={() => pickTable(t)}
                        className={`min-h-[72px] rounded-xl border-2 p-2 text-center font-semibold transition active:scale-95 ${
                          t.occupiedSince || offline
                            ? "bg-amber-50 border-amber-300 text-amber-900"
                            : "bg-white border-[#D5E7FB] hover:border-[#1E6FD9]"
                        }`}
                      >
                        <div className="text-lg">{t.label}</div>
                        <div className="text-xs font-normal mt-0.5">
                          {t.occupiedSince ? `Busy · ${minutesSince(t.occupiedSince)}` : offline ? "Busy · offline" : "Free"}
                        </div>
                        {booked && (
                          <div title={`Reserved for ${booked.name} (${booked.partySize})`} className="mt-1 inline-flex items-center gap-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-semibold px-2 py-0.5">
                            <CalendarClock className="w-3 h-3" aria-hidden="true" />
                            {new Date(booked.time).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
        )}
      </div>
    );
  }

  const cartPanel = (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
        <h2 className="font-bold text-lg">{placeName}</h2>
        <button onClick={() => setTable(null)} className="text-sm text-[#1E6FD9] px-2 py-1">Change</button>
      </div>
      {cart.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">Tap items to add them</p>
      ) : (
        <div className="flex-1 overflow-y-auto -mx-1 px-1 space-y-3">
          {cart.map((l) => (
            <div key={l.key} className="border-b pb-3">
              <div className="flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-sm">
                    {l.item.name}
                    {l.variant && <span className="text-gray-500"> ({l.variant.name})</span>}
                  </p>
                  {l.addons.length > 0 && (
                    <p className="text-xs text-gray-500">+ {l.addons.map((a) => a.name).join(", ")}</p>
                  )}
                </div>
                <span className="text-sm font-medium shrink-0">{money(linePrice(l))}</span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <div className="flex items-center border rounded-lg">
                  <button aria-label="Decrease" onClick={() => changeQty(l.key, -1)} className="w-10 h-10 text-lg">−</button>
                  <span className="w-8 text-center font-semibold">{l.quantity}</span>
                  <button aria-label="Increase" onClick={() => changeQty(l.key, 1)} className="w-10 h-10 text-lg">+</button>
                </div>
                <input
                  value={l.note}
                  onChange={(e) => setCart((prev) => prev.map((x) => (x.key === l.key ? { ...x, note: e.target.value } : x)))}
                  placeholder="Note (less spicy…)"
                  maxLength={200}
                  className="flex-1 min-w-0 border rounded-lg px-2 h-10 text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-3 space-y-2">
        {mode !== "DINE_IN" && (
          <div>
            <p className="text-xs text-gray-500 mb-1">Order from</p>
            <div className="flex flex-wrap gap-1.5">
              {SOURCES.map((x) => (
                <button key={x.key} type="button" onClick={() => setSource(x.key)}
                  className={`px-3 h-8 rounded-full border text-xs font-medium ${source === x.key ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {mode === "DELIVERY" && (
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" rows={2} maxLength={300} aria-label="Delivery address" className="border rounded-lg px-3 py-2 text-sm resize-none" />
            <input value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} placeholder="Charge ₹" inputMode="decimal" aria-label="Delivery charge" className="border rounded-lg px-3 h-10 text-sm self-start" />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer name"
            maxLength={80}
            className="border rounded-lg px-3 h-10 text-sm"
          />
          <input
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="Mobile (optional)"
            inputMode="tel"
            maxLength={14}
            className="border rounded-lg px-3 h-10 text-sm"
          />
        </div>
        <input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Instruction for kitchen (optional)"
          maxLength={300}
          className="w-full border rounded-lg px-3 h-10 text-sm"
        />
        <div className="text-sm space-y-0.5 pt-1">
          <div className="flex flex-wrap justify-between text-gray-500 gap-2">
            <span>Subtotal</span>
            <span>{money(subtotal)}</span>
          </div>
          {delivery > 0 && (
            <div className="flex flex-wrap justify-between text-gray-500 gap-2">
              <span>Delivery charge</span>
              <span>{money(delivery)}</span>
            </div>
          )}
          {data.taxPercent > 0 && (
            <div className="flex flex-wrap justify-between text-gray-500 gap-2">
              <span>{data.taxLabel} ({data.taxPercent}%)</span>
              <span>{money(tax)}</span>
            </div>
          )}
          <div className="flex flex-wrap justify-between font-bold text-base gap-2">
            <span>Total</span>
            <span>{money(subtotal + delivery + tax)}</span>
          </div>
        </div>
        <button
          onClick={submit}
          disabled={cart.length === 0 || submitting}
          className="w-full h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold disabled:opacity-50"
        >
          {submitting ? "Sending…" : `${offlineAt ? "Save offline" : "Send to Kitchen"}${itemCount ? ` · ${itemCount} item${itemCount > 1 ? "s" : ""}` : ""}`}
        </button>
      </div>
    </div>
  );

  return (
    <div className="lg:flex lg:gap-6 pb-24 lg:pb-0">
      {/* Menu */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-3">
          <button onClick={() => setTable(null)} className="text-sm text-[#1E6FD9] shrink-0" aria-label="Back to tables">
            ← Tables
          </button>
          <h1 className="text-xl font-bold truncate">New Order · {placeName}</h1>
        </div>
        {offlineNote}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dishes…"
          className="w-full border rounded-xl px-4 h-11 mb-3 bg-white"
          autoFocus
        />
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3 -mx-1 px-1">
          {[{ id: "ALL", name: "All" }, ...data.categories].map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCat(c.id)}
              className={`shrink-0 px-4 h-9 rounded-full text-sm border ${
                activeCat === c.id ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white border-gray-200"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {data.categories.length === 0 ? (
          <div className="bg-white rounded-xl border p-8 text-center">
            <p className="text-gray-600 mb-4">No available menu items.</p>
            <Link href="/dashboard/menu" className="text-[#1E6FD9] font-medium">Go to Menu →</Link>
          </div>
        ) : items.length === 0 ? (
          <p className="text-gray-400 text-center py-10">No dishes match &quot;{search}&quot;</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {items.map((item) => {
              const qty = qtyInCart(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => tapItem(item)}
                  className={`relative text-left bg-white rounded-xl border-2 p-3 min-h-[88px] transition active:scale-95 ${
                    qty ? "border-[#1E6FD9]" : "border-gray-100 hover:border-[#D5E7FB]"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <FoodDot type={item.foodType} />
                    <span className="font-medium text-sm leading-tight">{item.name}</span>
                  </div>
                  <div className="text-sm text-gray-600 mt-2">
                    {money(item.variants[0]?.price ?? item.basePrice)}
                    {(item.variants.length > 0 || item.addons.length > 0) && (
                      <span className="text-xs text-gray-400"> · options</span>
                    )}
                  </div>
                  {qty > 0 && (
                    <span className="absolute top-2 right-2 bg-[#1E6FD9] text-white text-xs font-bold rounded-full min-w-6 h-6 px-1.5 flex items-center justify-center">
                      {qty}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Cart — desktop pe side panel */}
      <aside className="hidden lg:block w-96 shrink-0">
        <div className="sticky top-4 bg-white rounded-2xl border p-4 max-h-[calc(100vh-2rem)] flex flex-col">{cartPanel}</div>
      </aside>

      {/* Cart — mobile pe neeche bar, tap karke sheet */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 p-3 bg-white border-t">
        <button
          onClick={() => setCartOpen(true)}
          disabled={cart.length === 0}
          className="w-full h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold flex flex-wrap items-center justify-between px-4 disabled:opacity-50 gap-2"
        >
          <span>{itemCount} item{itemCount === 1 ? "" : "s"}</span>
          <span>View cart · {money(subtotal + delivery + tax)}</span>
        </button>
      </div>
      {cartOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50 flex items-end" onClick={() => setCartOpen(false)}>
          <div
            className="bg-white w-full rounded-t-2xl p-4 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {cartPanel}
          </div>
        </div>
      )}

      {picking && (
        <OptionsSheet
          item={picking}
          onClose={() => setPicking(null)}
          onAdd={(variant, addons) => {
            addLine(picking, variant, addons);
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

function OptionsSheet({
  item,
  onClose,
  onAdd,
}: {
  item: MenuItem;
  onClose: () => void;
  onAdd: (variant: Option | null, addons: Option[]) => void;
}) {
  const [variant, setVariant] = useState<Option | null>(item.variants[0] ?? null);
  const [addons, setAddons] = useState<Option[]>([]);
  const price = (variant?.price ?? item.basePrice) + addons.reduce((a, o) => a + o.price, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap justify-between items-start mb-4 gap-2">
          <div className="flex items-center gap-2">
            <FoodDot type={item.foodType} />
            <h2 className="font-bold text-lg">{item.name}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 text-xl w-10 h-10 -mr-2 -mt-2"><X className="w-4 h-4" aria-hidden="true" /> </button>
        </div>

        {item.variants.length > 0 && (
          <div className="mb-4">
            <p className="text-sm font-semibold mb-2">Choose one</p>
            <div className="space-y-2">
              {item.variants.map((v) => (
                <label key={v.id} className="flex flex-wrap items-center justify-between border rounded-lg px-3 h-11 cursor-pointer gap-2">
                  <span className="flex items-center gap-2">
                    <input type="radio" name="variant" checked={variant?.id === v.id} onChange={() => setVariant(v)} />
                    {v.name}
                  </span>
                  <span className="text-sm text-gray-600">{money(v.price)}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {item.addons.length > 0 && (
          <div className="mb-4">
            <p className="text-sm font-semibold mb-2">Add-ons</p>
            <div className="space-y-2">
              {item.addons.map((a) => {
                const on = addons.some((x) => x.id === a.id);
                return (
                  <label key={a.id} className="flex flex-wrap items-center justify-between border rounded-lg px-3 h-11 cursor-pointer gap-2">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setAddons((prev) => (on ? prev.filter((x) => x.id !== a.id) : [...prev, a]))}
                      />
                      {a.name}
                    </span>
                    <span className="text-sm text-gray-600">+{money(a.price)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <button
          onClick={() => onAdd(variant, addons)}
          className="w-full h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold"
        >
          Add · {money(price)}
        </button>
      </div>
    </div>
  );
}
