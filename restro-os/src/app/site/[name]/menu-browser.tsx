"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Leaf, Plus, Search, X } from "lucide-react";
import { CartBar, Checkout, OptionsDialog, OrderTracker, Stepper, money, type CartLine, type CheckoutStatus, type OrderSetup, type SiteDish } from "./site-order";

// Site ka menu — khoj, "Veg only", aur category ki chipki patti (scroll ke saath chalu category badalti hai).
// Yahan "site-reveal" mat lagana: filter se naye item bante hain aur woh chhupe reh jaayenge (site-motion.tsx).
// "order" ho toh har dish par "Add" + cart + payment (parcel order) — site-order.tsx
export type { SiteDish } from "./site-order";
export type SiteMenu = { id: string; name: string; dishes: SiteDish[] }[];

const lineKey = (dishId: string, variantId: string | null, addonIds: string[]) => `${dishId}|${variantId ?? ""}|${[...addonIds].sort().join(",")}`;
const MAX_LINES = 40;

// Veg / non-veg / egg ka nishaan (dabba + bindi)
export function FoodMark({ food }: { food: string }) {
  const tone = food === "VEG" ? "border-green-700 text-green-700" : food === "EGG" ? "border-amber-600 text-amber-600" : "border-red-700 text-red-700";
  const text = food === "VEG" ? "Vegetarian" : food === "EGG" ? "Contains egg" : "Non-vegetarian";
  return (
    <span role="img" aria-label={text} title={text} className={`mt-[3px] inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-2 bg-white ${tone}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  );
}

export function MenuBrowser({ menu, currency, order }: { menu: SiteMenu; currency: string; order?: OrderSetup | null }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pick, setPick] = useState<SiteDish | null>(null);
  const [open, setOpen] = useState(false);
  const [placed, setPlaced] = useState<CheckoutStatus | { id: string } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const cartKey = order ? `site-cart:${order.site}` : "";
  const orderKey = order ? `site-order:${order.site}` : "";

  const byId = useMemo(() => new Map(menu.flatMap((c) => c.dishes).map((d) => [d.id, d])), [menu]);

  // Pichhli baar ka cart / chalu order (isi phone par) — menu se dobara milaya jaata hai, daam hamesha aaj ka
  useEffect(() => {
    if (!order) return;
    try {
      const saved = JSON.parse(localStorage.getItem(cartKey) || "[]") as { d: string; v: string | null; a: string[]; q: number }[];
      const next: CartLine[] = [];
      for (const x of Array.isArray(saved) ? saved.slice(0, MAX_LINES) : []) {
        const line = makeLine(byId.get(x?.d), x?.v ?? null, Array.isArray(x?.a) ? x.a : [], Number(x?.q));
        if (line) next.push(line);
      }
      setLines(next);
      const id = localStorage.getItem(orderKey);
      if (id && /^[0-9a-f-]{36}$/.test(id)) setPlaced({ id });
    } catch {
      // kharaab purana data — khaali cart
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!order || !loaded) return;
    try {
      localStorage.setItem(cartKey, JSON.stringify(lines.map((l) => ({ d: l.dishId, v: l.variantId, a: l.addons.map((a) => a.id), q: l.qty }))));
    } catch {
      // private mode — cart sirf is page tak
    }
  }, [lines, loaded, order, cartKey]);

  const add = (dish: SiteDish, variantId: string | null, addonIds: string[]) => {
    const line = makeLine(dish, variantId, addonIds, 1);
    if (!line) return;
    setLines((cur) => {
      const at = cur.findIndex((l) => l.key === line.key);
      if (at >= 0) return cur.map((l, i) => (i === at ? { ...l, qty: Math.min(20, l.qty + 1) } : l));
      return cur.length >= MAX_LINES ? cur : [...cur, line];
    });
  };
  const setQty = useCallback((key: string, qty: number) => setLines((cur) => (qty <= 0 ? cur.filter((l) => l.key !== key) : cur.map((l) => (l.key === key ? { ...l, qty: Math.min(20, qty) } : l)))), []);
  const inCart = (dishId: string) => lines.filter((l) => l.dishId === dishId).reduce((n, l) => n + l.qty, 0);
  const cartCount = lines.reduce((n, l) => n + l.qty, 0);
  const cartTotal = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const closeCheckout = useCallback(() => setOpen(false), []);
  const closePick = useCallback(() => setPick(null), []);
  const forget = useCallback(() => {
    setPlaced(null);
    try {
      localStorage.removeItem(orderKey);
    } catch {
      // koi baat nahi
    }
  }, [orderKey]);

  const [q, setQ] = useState("");
  const [veg, setVeg] = useState(false);
  const [active, setActive] = useState(menu[0]?.id ?? "");
  const chips = useRef<HTMLDivElement>(null);

  const all = useMemo(() => menu.flatMap((c) => c.dishes), [menu]);
  // "Veg only" tabhi jab dono tarah ki dish hon
  const mixed = all.some((d) => d.food === "VEG") && all.some((d) => d.food !== "VEG");

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return menu
      .map((c) => ({
        ...c,
        dishes: c.dishes.filter((d) => (!veg || d.food === "VEG") && (!term || d.name.toLowerCase().includes(term) || (d.description || "").toLowerCase().includes(term))),
      }))
      .filter((c) => c.dishes.length > 0);
  }, [menu, q, veg]);

  const ids = shown.map((c) => c.id).join(",");
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id.replace("menu-", ""));
      },
      { rootMargin: "-25% 0px -65% 0px" }
    );
    ids.split(",").filter(Boolean).forEach((id) => {
      const el = document.getElementById(`menu-${id}`);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [ids]);

  // Chalu category ka chip patti mein dikhta rahe (sirf patti khiske, page nahi)
  useEffect(() => {
    const bar = chips.current;
    const chip = bar?.querySelector<HTMLElement>(`[data-chip="${active}"]`);
    if (bar && chip) bar.scrollTo({ left: chip.offsetLeft - bar.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  const count = shown.reduce((n, c) => n + c.dishes.length, 0);

  return (
    <div ref={top} className="scroll-mt-28">
      {order && placed && <OrderTracker key={placed.id} site={order.site} restaurant={order.restaurant} currency={currency} first={placed} onDone={forget} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <label htmlFor="menu-search" className="sr-only">Search the menu</label>
          <input
            id="menu-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a dish"
            maxLength={40}
            className="w-full rounded-full border border-[var(--s-line)] bg-white py-3 pl-11 pr-10 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--s-accent)] [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Clear search">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {mixed && (
          <button
            type="button"
            role="switch"
            aria-checked={veg}
            onClick={() => setVeg(!veg)}
            className={`inline-flex items-center justify-center gap-2 self-start rounded-full border px-4 py-3 text-sm font-semibold transition sm:self-auto ${veg ? "border-green-700 bg-green-700 text-white" : "border-[var(--s-line)] bg-white text-slate-700 hover:border-green-700"}`}
          >
            <Leaf className="h-4 w-4" aria-hidden="true" /> Veg only
          </button>
        )}
        <p className="text-sm text-slate-500 sm:ml-auto" aria-live="polite">{count} {count === 1 ? "dish" : "dishes"}</p>
      </div>

      {shown.length > 1 && (
        <div className="sticky top-16 z-20 -mx-5 mt-5 border-y border-[var(--s-line)] bg-[var(--s-soft)]/95 backdrop-blur">
          <nav aria-label="Menu sections" ref={chips} className="site-scroll-x flex gap-2 overflow-x-auto px-5 py-3">
            {shown.map((c) => (
              <a
                key={c.id}
                href={`#menu-${c.id}`}
                data-chip={c.id}
                aria-current={active === c.id ? "true" : undefined}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${active === c.id ? "bg-[var(--s-ink)] text-white" : "bg-white text-slate-700 ring-1 ring-[var(--s-line)] hover:ring-slate-400"}`}
              >
                {c.name}
              </a>
            ))}
          </nav>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-[var(--s-line)] bg-white p-8 text-center text-slate-600">
          No dish matches your search.{" "}
          <button type="button" onClick={() => { setQ(""); setVeg(false); }} className="font-semibold text-[var(--s-accent)] underline underline-offset-4">Show the full menu</button>
        </p>
      ) : (
        <div className="mt-8 space-y-12">
          {shown.map((c) => (
            <section key={c.id} id={`menu-${c.id}`} aria-labelledby={`menu-h-${c.id}`} className="scroll-mt-36">
              <div className="flex items-baseline gap-4">
                <h3 id={`menu-h-${c.id}`} className="site-display text-2xl font-medium tracking-tight text-[var(--s-ink)] md:text-3xl">{c.name}</h3>
                <span className="h-px flex-1 bg-[var(--s-line)]" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">{c.dishes.length} {c.dishes.length === 1 ? "dish" : "dishes"}</span>
              </div>
              <ul className="mt-5 grid gap-4 md:grid-cols-2">
                {c.dishes.map((d) => (
                  <li key={d.id} className="flex gap-4 rounded-2xl border border-[var(--s-line)] bg-white p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(15,23,42,0.45)]">
                    <div className="min-w-0 flex-1">
                      <div className="flex gap-2.5">
                        <FoodMark food={d.food} />
                        <p className="text-[1.02rem] font-semibold leading-snug text-slate-900">{d.name}</p>
                      </div>
                      {(d.best || d.chef) && (
                        <p className="mt-2 flex flex-wrap gap-1.5">
                          {d.best && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">Bestseller</span>}
                          {d.chef && <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-900">Chef&apos;s special</span>}
                        </p>
                      )}
                      {d.description && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">{d.description}</p>}
                      <p className="mt-2.5 text-base font-bold text-[var(--s-accent)]">
                        {d.from && <span className="text-sm font-normal text-slate-500">from </span>}
                        {money(d.price, currency)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end justify-between gap-3">
                      {d.image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={d.image} alt="" loading="lazy" className="h-24 w-24 rounded-xl object-cover sm:h-28 sm:w-28" />
                      )}
                      {order && (() => {
                        const n = inCart(d.id);
                        const options = d.variants.length > 0 || d.addons.length > 0;
                        if (n > 0 && !options) return <Stepper qty={n} onChange={(qty) => setQty(lineKey(d.id, null, []), qty)} name={d.name} />;
                        return (
                          <button
                            type="button"
                            onClick={() => (options ? setPick(d) : add(d, null, []))}
                            aria-label={`Add ${d.name} to your order`}
                            className="mt-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--s-accent)] bg-white px-4 py-2 text-sm font-bold text-[var(--s-accent)] transition hover:bg-[var(--s-accent)] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" /> Add{n > 0 ? ` · ${n}` : ""}
                          </button>
                        );
                      })()}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {order && pick && <OptionsDialog dish={pick} currency={currency} onClose={closePick} onAdd={(v, a) => { add(pick, v, a); setPick(null); }} />}
      {order && cartCount > 0 && !open && !pick && <CartBar count={cartCount} total={cartTotal} currency={currency} onOpen={() => setOpen(true)} />}
      {order && open && (
        <Checkout
          setup={order}
          currency={currency}
          lines={lines}
          setQty={setQty}
          onClose={closeCheckout}
          onPlaced={(status) => {
            setLines([]);
            setOpen(false);
            setPlaced(status);
            try {
              localStorage.setItem(orderKey, status.id);
            } catch {
              // haal sirf is page tak
            }
            top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
      )}
    </div>
  );
}

// Cart ki ek line — naam aur daam hamesha menu se (bheja hua daam kabhi nahi; server bhi apna daam lagata hai)
function makeLine(dish: SiteDish | undefined, variantId: string | null, addonIds: string[], qty: number): CartLine | null {
  if (!dish || !Number.isFinite(qty) || qty < 1) return null;
  const variant = dish.variants.length ? dish.variants.find((v) => v.id === variantId) : null;
  if (dish.variants.length && !variant) return null;
  const addons = dish.addons.filter((a) => addonIds.includes(a.id));
  return {
    key: lineKey(dish.id, variant?.id ?? null, addons.map((a) => a.id)),
    dishId: dish.id,
    name: dish.name,
    variantId: variant?.id ?? null,
    variantName: variant?.name ?? null,
    addons,
    unit: (variant ? variant.price : dish.price) + addons.reduce((n, a) => n + a.price, 0),
    qty: Math.min(20, Math.floor(qty)),
  };
}
