"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Armchair, ArrowRight, ChefHat, IndianRupee, Printer, ShoppingBag, X, type LucideIcon } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { placeLabel } from "@/lib/place-label";

// Dashboard ke 4 stat cards — dabao toh side panel mein poori list (phone pe neeche se)

export type StatKey = "orders" | "collected" | "kitchen" | "tables";
export interface Stat {
  key: StatKey;
  label: string;
  value: string;
  sub: string;
  color: string;
}

const ICONS: Record<StatKey, LucideIcon> = { orders: ShoppingBag, collected: IndianRupee, kitchen: ChefHat, tables: Armchair };
const FULL_PAGE: Record<StatKey, { href: string; label: string }> = {
  orders: { href: "/dashboard/orders", label: "Live Orders" },
  collected: { href: "/dashboard/billing", label: "Billing" },
  kitchen: { href: "/dashboard/kot", label: "KOT" },
  tables: { href: "/dashboard/billing", label: "Billing" },
};

interface OrderRow {
  id: string;
  orderNumber: number;
  status: string;
  tableLabel: string;
  total: number;
  createdAt: string;
  items: { name: string; variant: string | null; quantity: number }[];
}
interface OpenTable {
  sessionId: string;
  tableLabel: string;
  customerName: string | null;
  startedAt: string;
  orders: { id: string; status: string; total: number }[];
  preview: { total: number; due: number };
}
interface Invoice {
  id: string;
  sessionId: string;
  invoiceNumber: string;
  tableLabel: string | null;
  customerName: string | null;
  total: number;
  paymentMethod: string | null;
  // Split bill ke hisse + "Cash ₹500 + UPI ₹700"
  parts?: { method: string; amount: number }[];
  paymentLabel?: string;
  createdAt: string;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  NEW: { label: "New", cls: "bg-blue-100 text-blue-700" },
  ACCEPTED: { label: "Accepted", cls: "bg-indigo-100 text-indigo-700" },
  PREPARING: { label: "Cooking", cls: "bg-amber-100 text-amber-800" },
  READY: { label: "Ready", cls: "bg-emerald-100 text-emerald-700" },
  COMPLETED: { label: "Served", cls: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelled", cls: "bg-red-100 text-red-700" },
};
const PAY_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other", ONLINE: "Online" };

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const minsSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
const dur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`);
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export function StatCards({ stats }: { stats: Stat[] }) {
  const [open, setOpen] = useState<StatKey | null>(null);

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-8">
        {stats.map((stat) => {
          const Icon = ICONS[stat.key];
          return (
            <button
              key={stat.key}
              onClick={() => setOpen(stat.key)}
              className="text-left bg-white rounded-xl border border-gray-200 p-4 sm:p-5 transition hover:-translate-y-0.5 hover:shadow-md hover:border-[#9CC4F0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6FD9]"
            >
              <div className="flex items-center gap-2.5">
                <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${stat.color}`}>
                  <Icon className="w-[18px] h-[18px]" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span className="text-xs sm:text-sm font-medium text-gray-600 leading-tight">{stat.label}</span>
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-3">{stat.value}</p>
              <p className="text-xs text-gray-500 mt-1 flex items-center justify-between gap-1">
                <span>{stat.sub}</span>
                <span className="text-[#1E6FD9] font-medium hidden sm:inline">View →</span>
              </p>
            </button>
          );
        })}
      </div>
      {open && <DetailPanel kind={open} title={stats.find((s) => s.key === open)!.label} onClose={() => setOpen(null)} />}
    </>
  );
}

function DetailPanel({ kind, title, onClose }: { kind: StatKey; title: string; onClose: () => void }) {
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [billing, setBilling] = useState<{ openTables: OpenTable[]; invoices: Invoice[] } | null>(null);
  const [filter, setFilter] = useState<"all" | "active" | "cancelled">("all");
  const needsOrders = kind === "orders" || kind === "kitchen";

  // Panel khula ho tab tak har 15 sec taaza data
  usePolling(
    async () => {
      if (needsOrders) {
        const j = await (await fetch("/billiard/api/orders?today=true")).json();
        if (j.success) setOrders(j.data);
      } else {
        const j = await (await fetch("/billiard/api/billing")).json();
        if (j.success) setBilling({ openTables: j.data.openTables, invoices: j.data.invoices });
      }
    },
    15000,
    { key: kind }
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const loading = needsOrders ? !orders : !billing;
  const Icon = ICONS[kind];
  const full = FULL_PAGE[kind];

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-end sm:items-stretch sm:justify-end" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white w-full sm:max-w-md max-h-[88vh] sm:max-h-none sm:h-full rounded-t-2xl sm:rounded-none flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-5 py-4 border-b">
          <Icon className="w-5 h-5 text-[#1E6FD9]" aria-hidden="true" />
          <h2 className="font-bold text-lg flex-1">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 rounded-xl bg-gray-100" />)}
            </div>
          ) : kind === "orders" ? (
            <OrdersList orders={orders!} filter={filter} setFilter={setFilter} />
          ) : kind === "kitchen" ? (
            <KitchenList orders={orders!} />
          ) : kind === "collected" ? (
            <CollectedList invoices={billing!.invoices} />
          ) : (
            <TablesList tables={billing!.openTables} />
          )}
        </div>

        <div className="border-t px-5 py-3">
          <Link href={full.href} className="flex items-center justify-center gap-2 h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold text-sm">
            Open {full.label} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-center text-gray-400 py-10">{text}</p>;
}

function itemsText(items: OrderRow["items"]) {
  return items.map((i) => `${i.quantity}× ${i.name}${i.variant ? ` (${i.variant})` : ""}`).join(", ");
}

function OrdersList({
  orders,
  filter,
  setFilter,
}: {
  orders: OrderRow[];
  filter: "all" | "active" | "cancelled";
  setFilter: (f: "all" | "active" | "cancelled") => void;
}) {
  const active = ["NEW", "ACCEPTED", "PREPARING", "READY"];
  const shown = orders.filter((o) =>
    filter === "all" ? true : filter === "active" ? active.includes(o.status) : o.status === "CANCELLED"
  );
  return (
    <>
      <div className="flex gap-2 mb-3">
        {(["all", "active", "cancelled"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 h-8 rounded-full text-xs font-semibold capitalize ${filter === f ? "bg-[#0F2E57] text-white" : "bg-gray-100 text-gray-600"}`}
          >
            {f}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty text="No orders here yet today" />
      ) : (
        <div className="space-y-2">
          {shown.map((o) => {
            const st = STATUS[o.status] ?? STATUS.NEW;
            return (
              <div key={o.id} className="rounded-xl border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm">
                    #{o.orderNumber} · {placeLabel(o.tableLabel)}
                  </p>
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${st.cls}`}>{st.label}</span>
                </div>
                <p className="text-xs text-gray-600 mt-1 truncate">{itemsText(o.items)}</p>
                <p className="text-xs text-gray-500 mt-1 flex justify-between">
                  <span>{time(o.createdAt)}</span>
                  <span className="font-semibold text-gray-800">{inr(o.total)}</span>
                </p>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function KitchenList({ orders }: { orders: OrderRow[] }) {
  const cooking = orders.filter((o) => ["NEW", "ACCEPTED", "PREPARING"].includes(o.status));
  const ready = orders.filter((o) => o.status === "READY");
  const card = (o: OrderRow) => {
    const m = minsSince(o.createdAt);
    const st = STATUS[o.status] ?? STATUS.NEW;
    return (
      <div key={o.id} className="rounded-xl border p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold text-sm">
            {placeLabel(o.tableLabel)} · #{o.orderNumber}
          </p>
          <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${st.cls}`}>{st.label}</span>
        </div>
        <p className="text-sm text-gray-700 mt-1">{itemsText(o.items)}</p>
        <p className={`text-xs mt-1 font-medium ${m >= 20 && o.status !== "READY" ? "text-red-600" : "text-gray-500"}`}>
          {o.status === "READY" ? "Ready — waiting to be served" : `Waiting ${dur(m)}`}
        </p>
      </div>
    );
  };
  return (
    <>
      <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase mb-2">In the kitchen ({cooking.length})</p>
      {cooking.length === 0 ? <Empty text="Nothing cooking right now" /> : <div className="space-y-2">{cooking.map(card)}</div>}
      <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase mt-5 mb-2">Ready to serve ({ready.length})</p>
      {ready.length === 0 ? <Empty text="No dishes waiting to be served" /> : <div className="space-y-2">{ready.map(card)}</div>}
    </>
  );
}

function CollectedList({ invoices }: { invoices: Invoice[] }) {
  const sums: Record<string, number> = {};
  for (const i of invoices) {
    // Split bill — har hissa apne tareeke mein (online wala hissa "Online")
    const parts = i.parts ?? [{ method: i.paymentMethod ?? "OTHER", amount: i.total }];
    const counter = parts.reduce((a, p) => a + p.amount, 0);
    for (const p of parts) {
      const k = PAY_LABEL[p.method] ?? "Other";
      sums[k] = (sums[k] || 0) + p.amount;
    }
    if (i.total - counter > 0.5) sums.Online = (sums.Online || 0) + (i.total - counter);
  }
  const total = invoices.reduce((a, i) => a + i.total, 0);
  return (
    <>
      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 mb-3">
        <p className="text-xs text-emerald-800">Collected today</p>
        <p className="text-2xl font-bold text-emerald-900">{inr(total)}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-emerald-800">
          {Object.entries(sums).map(([k, v]) => (
            <span key={k}>
              {k} <b>{inr(v)}</b>
            </span>
          ))}
        </div>
      </div>
      {invoices.length === 0 ? (
        <Empty text="No bills settled yet today" />
      ) : (
        <div className="space-y-2">
          {invoices.map((inv) => (
            <div key={inv.id} className="rounded-xl border p-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm">
                  {inv.invoiceNumber} · {placeLabel(inv.tableLabel)}
                </p>
                <p className="text-xs text-gray-500">
                  {time(inv.createdAt)} · {inv.paymentLabel ?? PAY_LABEL[inv.paymentMethod ?? ""] ?? "—"}
                  {inv.customerName ? ` · ${inv.customerName}` : ""}
                </p>
              </div>
              <span className="font-semibold text-sm">{inr(inv.total)}</span>
              <a href={`/billiard/print/bill/${inv.sessionId}`} target="_blank" rel="noopener noreferrer" aria-label="Print bill" className="w-9 h-9 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">
                <Printer className="w-4 h-4" />
              </a>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function TablesList({ tables }: { tables: OpenTable[] }) {
  if (tables.length === 0) return <Empty text="All tables are free — no bills pending" />;
  return (
    <div className="space-y-2">
      {tables.map((t) => {
        const live = t.orders.filter((o) => o.status !== "CANCELLED" && o.status !== "AWAITING_PAYMENT");
        return (
          <div key={t.sessionId} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{placeLabel(t.tableLabel)}</p>
              <p className="font-bold">{inr(t.preview.total)}</p>
            </div>
            <p className="text-xs text-gray-600 mt-0.5">
              Seated {dur(minsSince(t.startedAt))} · {live.length} order{live.length === 1 ? "" : "s"}
              {t.customerName ? ` · ${t.customerName}` : ""}
              {t.preview.due < t.preview.total && t.preview.due >= 0 ? ` · ${inr(t.preview.due)} due` : ""}
            </p>
            <Link
              href={`/dashboard/billing?settle=${t.sessionId}`}
              className="mt-2 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white text-sm font-semibold"
            >
              Settle bill <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        );
      })}
    </div>
  );
}
