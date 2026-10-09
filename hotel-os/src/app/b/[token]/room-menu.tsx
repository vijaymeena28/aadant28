"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Minus, Plus, Search, X } from "lucide-react";
import { FoodMark } from "@/components/food-mark";
import { inr } from "@/lib/hotel/ui";

// Room se khana mangwana — restaurant ke QR menu jaisa: category, search, Veg only, photo, Half/Full, add-ons, cart.
// Paisa room ke bill mein (staff "Delivered" kare tab).

export interface MenuCat {
  id: string;
  name: string;
  items: MenuDish[];
}
export interface MenuDish {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image: string | null;
  foodType: string;
  isBestseller: boolean;
  spiceLevel: number;
  variants: { id: string; name: string; price: number }[];
  addons: { id: string; name: string; price: number }[];
}
export interface OrderLine {
  menuItemId: string;
  variantId: string | null;
  addonIds: string[];
  qty: number;
}
interface CartLine extends OrderLine {
  key: string;
  name: string;
  detail: string;
  unit: number;
  foodType: string;
}

const lineKey = (l: OrderLine) => `${l.menuItemId}|${l.variantId ?? ""}|${[...l.addonIds].sort().join(",")}`;

export function RoomMenu({ menu, busy, onPlace }: { menu: MenuCat[]; busy: boolean; onPlace: (lines: OrderLine[], note: string) => Promise<boolean> }) {
  const [q, setQ] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [picking, setPicking] = useState<MenuDish | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [note, setNote] = useState("");
  const sections = useRef<Record<string, HTMLElement | null>>({});

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return menu
      .map((c) => ({
        ...c,
        items: c.items.filter(
          (i) => (!vegOnly || i.foodType === "VEG") && (!term || i.name.toLowerCase().includes(term) || (i.description ?? "").toLowerCase().includes(term))
        ),
      }))
      .filter((c) => c.items.length > 0);
  }, [menu, q, vegOnly]);

  const add = (dish: MenuDish, variantId: string | null, addonIds: string[], qty: number) => {
    const v = dish.variants.find((x) => x.id === variantId);
    const ads = dish.addons.filter((a) => addonIds.includes(a.id));
    const line: OrderLine = { menuItemId: dish.id, variantId, addonIds, qty };
    const key = lineKey(line);
    setCart((c) => {
      const found = c.find((x) => x.key === key);
      if (found) return c.map((x) => (x.key === key ? { ...x, qty: Math.min(20, x.qty + qty) } : x));
      return [
        ...c,
        {
          ...line,
          key,
          name: dish.name,
          detail: [v?.name, ...ads.map((a) => a.name)].filter(Boolean).join(", "),
          unit: (v ? v.price : dish.price) + ads.reduce((s, a) => s + a.price, 0),
          foodType: dish.foodType,
        },
      ];
    });
  };

  const qtyOf = (dishId: string) => cart.filter((l) => l.menuItemId === dishId).reduce((s, l) => s + l.qty, 0);
  const setLineQty = (key: string, qty: number) =>
    setCart((c) => (qty <= 0 ? c.filter((l) => l.key !== key) : c.map((l) => (l.key === key ? { ...l, qty: Math.min(20, qty) } : l))));
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const total = cart.reduce((s, l) => s + l.qty * l.unit, 0);

  // Seedha "Add" — option wale dish pe chunne ka sheet
  const tapAdd = (dish: MenuDish) => {
    if (dish.variants.length || dish.addons.length) setPicking(dish);
    else add(dish, null, [], 1);
  };

  const place = async () => {
    const ok = await onPlace(cart.map(({ menuItemId, variantId, addonIds, qty }) => ({ menuItemId, variantId, addonIds, qty })), note);
    if (ok) {
      setCart([]);
      setNote("");
      setShowCart(false);
    }
  };

  if (showCart) {
    return (
      <div>
        <button onClick={() => setShowCart(false)} className="inline-flex items-center gap-1 text-sm text-[#1558B0] font-medium mb-3"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to menu</button>
        <ul className="divide-y">
          {cart.map((l) => (
            <li key={l.key} className="py-3 flex items-start gap-3">
              <FoodMark type={l.foodType} className="mt-1" />
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-gray-900">{l.name}</span>
                {l.detail && <span className="block text-xs text-gray-500">{l.detail}</span>}
                <span className="block text-sm text-gray-700">{inr(l.unit * l.qty)}</span>
              </span>
              <Stepper qty={l.qty} label={l.name} onChange={(n) => setLineQty(l.key, n)} />
            </li>
          ))}
        </ul>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Cooking note (optional) — less spicy, no onion…" className="mt-3 w-full px-3 py-2.5 border rounded-lg text-sm" />
        <div className="flex justify-between font-bold text-base mt-4"><span>Total</span><span>{inr(total)}</span></div>
        <button disabled={busy || cart.length === 0} onClick={place} className="mt-3 w-full h-12 rounded-xl bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-semibold">
          {busy ? "Placing order…" : `Place order · ${inr(total)}`}
        </button>
        <p className="text-xs text-gray-500 text-center mt-2">Added to your room bill. Pay at check-out.</p>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <div className="flex gap-2 mb-3">
        <label className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes" aria-label="Search dishes" className="w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm" />
        </label>
        <button onClick={() => setVegOnly((v) => !v)} aria-pressed={vegOnly}
          className={`px-3 rounded-xl border text-sm font-medium inline-flex items-center gap-1.5 ${vegOnly ? "border-green-600 bg-green-50 text-green-800" : "text-gray-700"}`}>
          <FoodMark type="VEG" /> Veg only
        </button>
      </div>

      {shown.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-2 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
          {shown.map((c) => (
            <button key={c.id} onClick={() => sections.current[c.id]?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="shrink-0 px-3 py-1.5 rounded-full bg-gray-100 text-sm font-medium text-gray-700">
              {c.name}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 && <p className="text-sm text-gray-500 text-center py-8">No dishes match.</p>}

      {shown.map((c) => (
        <section key={c.id} ref={(el) => { sections.current[c.id] = el; }} className="mb-4 scroll-mt-2">
          <h3 className="font-bold text-gray-900 mb-1">{c.name}</h3>
          <ul className="divide-y">
            {c.items.map((d) => {
              const n = qtyOf(d.id);
              const from = d.variants.length ? Math.min(...d.variants.map((v) => v.price)) : d.price;
              return (
                <li key={d.id} className="py-3 flex gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="flex items-center gap-1.5">
                      <FoodMark type={d.foodType} />
                      {d.isBestseller && <span className="text-[10px] font-bold uppercase text-amber-700 bg-amber-100 rounded px-1.5 py-0.5">Bestseller</span>}
                    </p>
                    <p className="font-semibold text-gray-900 mt-0.5">{d.name}{d.spiceLevel > 0 ? ` ${"🌶️".repeat(Math.min(3, d.spiceLevel))}` : ""}</p>
                    <p className="text-sm text-gray-800">{d.variants.length ? `from ${inr(from)}` : inr(from)}</p>
                    {d.description && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{d.description}</p>}
                  </div>
                  <div className="w-28 shrink-0 flex flex-col items-center">
                    {d.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.image} alt="" loading="lazy" className="w-28 h-24 rounded-xl object-cover bg-gray-100" />
                    )}
                    <button onClick={() => tapAdd(d)}
                      className={`${d.image ? "-mt-4" : ""} h-9 px-5 rounded-lg border border-[#1E6FD9] bg-white text-[#1E6FD9] font-bold text-sm shadow-sm`}>
                      {n > 0 ? `${n} added` : "ADD"}
                    </button>
                    {(d.variants.length > 0 || d.addons.length > 0) && <span className="text-[10px] text-gray-400 mt-0.5">options</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {count > 0 && (
        <button onClick={() => setShowCart(true)} className="sticky bottom-0 w-full h-12 rounded-xl bg-[#0F2E57] text-white font-semibold flex items-center justify-between px-4 shadow-lg">
          <span>{count} item{count === 1 ? "" : "s"} · {inr(total)}</span>
          <span>View cart →</span>
        </button>
      )}

      {picking && <OptionsSheet dish={picking} onClose={() => setPicking(null)} onAdd={(v, a, n) => { add(picking, v, a, n); setPicking(null); }} />}
    </div>
  );
}

function Stepper({ qty, label, onChange }: { qty: number; label: string; onChange: (n: number) => void }) {
  return (
    <span className="flex items-center gap-2 shrink-0">
      <button onClick={() => onChange(qty - 1)} aria-label={`Less ${label}`} className="w-8 h-8 rounded-full border flex items-center justify-center"><Minus className="w-4 h-4" /></button>
      <span className="w-5 text-center font-semibold">{qty}</span>
      <button onClick={() => onChange(qty + 1)} aria-label={`More ${label}`} className="w-8 h-8 rounded-full border border-[#1E6FD9] text-[#1E6FD9] flex items-center justify-center"><Plus className="w-4 h-4" /></button>
    </span>
  );
}

// Half / Full aur add-ons chuno
function OptionsSheet({ dish, onClose, onAdd }: { dish: MenuDish; onClose: () => void; onAdd: (variantId: string | null, addonIds: string[], qty: number) => void }) {
  const [variantId, setVariantId] = useState<string | null>(dish.variants[0]?.id ?? null);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const v = dish.variants.find((x) => x.id === variantId);
  const unit = (v ? v.price : dish.price) + dish.addons.filter((a) => addonIds.includes(a.id)).reduce((s, a) => s + a.price, 0);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-[60]" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[85vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <p className="flex items-center gap-1.5"><FoodMark type={dish.foodType} /> <span className="font-bold text-gray-900">{dish.name}</span></p>
            {dish.description && <p className="text-xs text-gray-500 mt-1">{dish.description}</p>}
          </div>
          <button onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        {dish.variants.length > 0 && (
          <fieldset className="mb-4">
            <legend className="text-sm font-semibold text-gray-900 mb-2">Choose size</legend>
            {dish.variants.map((x) => (
              <label key={x.id} className="flex items-center justify-between py-2 border-b last:border-0 cursor-pointer">
                <span className="flex items-center gap-2"><input type="radio" name="variant" checked={variantId === x.id} onChange={() => setVariantId(x.id)} className="w-4 h-4 accent-[#1E6FD9]" /> {x.name}</span>
                <span className="text-sm text-gray-700">{inr(x.price)}</span>
              </label>
            ))}
          </fieldset>
        )}

        {dish.addons.length > 0 && (
          <fieldset className="mb-4">
            <legend className="text-sm font-semibold text-gray-900 mb-2">Add-ons <span className="font-normal text-gray-500">(optional)</span></legend>
            {dish.addons.map((a) => (
              <label key={a.id} className="flex items-center justify-between py-2 border-b last:border-0 cursor-pointer">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={addonIds.includes(a.id)} onChange={(e) => setAddonIds((c) => (e.target.checked ? [...c, a.id] : c.filter((x) => x !== a.id)))} className="w-4 h-4 accent-[#1E6FD9]" />
                  {a.name}
                </span>
                <span className="text-sm text-gray-700">+{inr(a.price)}</span>
              </label>
            ))}
          </fieldset>
        )}

        <div className="flex items-center gap-3">
          <Stepper qty={qty} label={dish.name} onChange={(n) => setQty(Math.max(1, Math.min(20, n)))} />
          <button onClick={() => onAdd(variantId, addonIds, qty)} className="flex-1 h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold">
            Add · {inr(unit * qty)}
          </button>
        </div>
      </div>
    </div>
  );
}
