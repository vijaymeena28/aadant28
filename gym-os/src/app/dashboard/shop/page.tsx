"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { inr, PAY_METHODS } from "@/lib/gym-shared";
import { promptDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, btnSoft, Field, inputCls, Modal } from "../gym-ui";

// Shop — supplements / shaker / t-shirt bechna + stock

interface Product {
  id: string;
  name: string;
  price: string;
  stock: number;
  isActive: boolean;
}

export default function ShopPage() {
  const [rows, setRows] = useState<Product[] | null>(() => peekApi<Product[]>("products"));
  const [form, setForm] = useState<{ id?: string; name: string; price: string; stock: string; isActive: boolean } | null>(null);
  const [sell, setSell] = useState<Product | null>(null);

  const load = useCallback(() => {
    api<Product[]>("products").then(setRows).catch((e) => toast.error(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Shop</h1>
        <button className={btnPrimary} onClick={() => setForm({ name: "", price: "", stock: "0", isActive: true })}>+ Product</button>
      </div>
      {rows?.length === 0 && <div className="bg-white border rounded-xl p-8 text-center text-gray-400">Add protein, shakers, t-shirts… and sell them here. Sales show in Billing and Reports.</div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {rows?.map((p) => (
          <div key={p.id} className={`bg-white border rounded-xl p-4 ${p.isActive ? "" : "opacity-60"}`}>
            <p className="font-semibold text-gray-900">{p.name}</p>
            <p className="text-xl font-bold">{inr(Number(p.price))}</p>
            <p className={`text-xs font-semibold ${p.stock <= 3 ? "text-red-600" : "text-gray-500"}`}>Stock: {p.stock}{p.stock <= 3 ? " — low" : ""}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button className={btnPrimary} onClick={() => setSell(p)} disabled={!p.isActive}><ShoppingBag className="w-4 h-4" />Sell</button>
              <button className={btnSoft} onClick={async () => {
                const v = await promptDialog(`New stock arrived for ${p.name} — how many?`, "10");
                const n = Number(v);
                if (!v || !Number.isInteger(n) || n === 0) return;
                await api("products", { method: "PATCH", json: { id: p.id, addStock: n } }).catch((e) => toast.error(e.message));
                load();
              }}>+ Stock</button>
              <button className="text-xs text-gray-500" onClick={() => setForm({ id: p.id, name: p.name, price: String(Number(p.price)), stock: String(p.stock), isActive: p.isActive })}>Edit</button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit product" : "New product"}>
        {form && (
          <div className="space-y-3">
            <Field label="Name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Whey protein 1 kg" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price ₹"><input type="number" className={inputCls} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
              <Field label="Stock"><input type="number" className={inputCls} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Available to sell</label>
            <button className={`${btnPrimary} w-full`} onClick={async () => {
              try {
                const body = { id: form.id, name: form.name, price: Number(form.price) || 0, stock: Number(form.stock) || 0, isActive: form.isActive };
                await api("products", { method: form.id ? "PATCH" : "POST", json: body });
                setForm(null);
                load();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}>Save</button>
          </div>
        )}
      </Modal>

      <SellModal product={sell} onClose={() => setSell(null)} onDone={() => { setSell(null); load(); }} />
    </div>
  );
}

function SellModal({ product, onClose, onDone }: { product: Product | null; onClose: () => void; onDone: () => void }) {
  const [qty, setQty] = useState(1);
  const [method, setMethod] = useState("CASH");
  const [member, setMember] = useState("");
  const [matches, setMatches] = useState<{ id: string; name: string; memberNo: number }[]>([]);
  const [memberId, setMemberId] = useState<string | null>(null);
  useEffect(() => {
    setQty(1);
    setMember("");
    setMemberId(null);
  }, [product]);
  useEffect(() => {
    if (!member.trim() || memberId) return setMatches([]);
    const t = setTimeout(() => {
      api<{ rows: { id: string; name: string; memberNo: number }[] }>(`members?tab=all&q=${encodeURIComponent(member)}`).then((r) => setMatches(r.rows.slice(0, 5))).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [member, memberId]);
  if (!product) return null;
  const total = Number(product.price) * qty;
  return (
    <Modal open onClose={onClose} title={`Sell ${product.name}`}>
      <div className="space-y-3">
        <div className="flex items-center justify-center gap-4">
          <button className={btnSoft} onClick={() => setQty(Math.max(1, qty - 1))}><Minus className="w-4 h-4" /></button>
          <span className="text-2xl font-bold w-10 text-center">{qty}</span>
          <button className={btnSoft} onClick={() => setQty(qty + 1)}><Plus className="w-4 h-4" /></button>
        </div>
        <p className="text-center text-lg">Total <b>{inr(total)}</b></p>
        <Field label="Member (optional)">
          <input className={inputCls} value={member} onChange={(e) => { setMember(e.target.value); setMemberId(null); }} placeholder="Name / phone / member no" />
        </Field>
        {matches.length > 0 && (
          <div className="border rounded-lg divide-y">
            {matches.map((m) => <button key={m.id} className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50" onClick={() => { setMemberId(m.id); setMember(`${m.name} #${m.memberNo}`); setMatches([]); }}>{m.name} #{m.memberNo}</button>)}
          </div>
        )}
        <Field label="Paid by">
          <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
        </Field>
        <button className={`${btnPrimary} w-full`} onClick={async () => {
          try {
            const r = await api<{ id: string; receiptNo: number }>("payments", { method: "POST", json: { kind: "PRODUCT", productId: product.id, qty, method, memberId } });
            toast.success(`Sold · Receipt #${r.receiptNo}`);
            onDone();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}>Save sale</button>
      </div>
    </Modal>
  );
}
