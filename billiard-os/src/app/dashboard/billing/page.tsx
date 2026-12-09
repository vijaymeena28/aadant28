"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { mainMethod, splitEqually, type CounterMethod } from "@/lib/invoice-payments";
import { promptDialog } from "@/components/dialogs";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import { Armchair, Banknote, Bike, Check, CreditCard, Gift, Hourglass, MapPin, Package, Plus, Printer, ReceiptText, Smartphone, Split, TriangleAlert, UserRound, Users, Wallet, X } from "lucide-react";
import { getPrinterSettings, printBill, printerName } from "@/lib/bt-printer";

interface BillItem {
  name: string;
  variant: string | null;
  addons: string[];
  quantity: number;
  total: number;
  paidOnline?: boolean;
  round?: number;
}

interface OpenTable {
  sessionId: string;
  tableLabel: string;
  // Parcel / Delivery (dine-in pe DINE_IN)
  orderType?: string;
  source?: string | null;
  deliveryAddress?: string | null;
  deliveryCharge?: number;
  customerName: string | null;
  customerPhone: string | null;
  startedAt: string;
  pendingInKitchen: number;
  awaitingVerification: number;
  loyalty: {
    cardName: string;
    stampIcon: string;
    stamps: number;
    size: number;
    minBillAmount: number;
    available: { id: string; title: string; stampsRequired: number; discount: number }[];
  } | null;
  amounts: {
    paidSubtotal: number;
    paidTax: number;
    paidTotal: number;
    unpaidSubtotal: number;
    unpaidOffer?: number;
    offerDiscount?: number;
    offerNames?: string[];
  };
  orders: { id: string; orderNumber: number; status: string; total: number }[];
  items: BillItem[];
  preview: { subtotal: number; total: number; paidOnline: number; due: number };
}

interface InvoiceRow {
  id: string;
  sessionId: string;
  invoiceNumber: string;
  tableLabel: string | null;
  customerName: string | null;
  customerPhone?: string | null;
  total: number;
  paymentMethod: string | null;
  // Split bill ke hisse + "Cash ₹500 + UPI ₹700"
  parts?: { method: string; amount: number }[];
  paymentLabel?: string;
  createdAt: string;
}

// Bill WhatsApp pe — number na ho toh poochho; link + sandesh staff ke WhatsApp mein khulta hai
async function sendBillOnWhatsApp(invoiceId: string, knownPhone?: string | null) {
  let phone = knownPhone?.replace(/\D/g, "").slice(-10) || "";
  if (!/^[6-9]\d{9}$/.test(phone)) {
    const typed = await promptDialog("Customer's WhatsApp number (10 digits)", "", { confirmLabel: "Send", inputType: "tel" });
    if (typed === null) return;
    phone = typed.replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }
  }
  try {
    const j = await (await fetch("/billiard/api/billing/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invoiceId, phone }) })).json();
    if (!j.success) return toast.error(j.error || "Could not create the bill link");
    const wa = `https://wa.me/91${phone}?text=${encodeURIComponent(j.data.text)}`;
    if (!window.open(wa, "_blank")) window.location.href = wa;
  } catch {
    toast.error("Network problem — please try again");
  }
}

const PAYMENT_METHODS = [
  { key: "CASH", label: "Cash", icon: Banknote },
  { key: "UPI", label: "UPI", icon: Smartphone },
  { key: "CARD", label: "Card", icon: CreditCard },
  { key: "OTHER", label: "Other", icon: Wallet },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

// Dine-in = kursi; Parcel = dabba; Delivery = bike
function TableIcon({ type }: { type?: string }) {
  const Icon = type === "DELIVERY" ? Bike : type === "TAKEAWAY" ? Package : Armchair;
  return <Icon className="w-4 h-4 inline" aria-hidden="true" />;
}

export default function BillingPage() {
  // Pichhli baar ka data turant — naya peeche se (har 15 sec)
  type BillingCache = { openTables: OpenTable[]; invoices: InvoiceRow[]; taxPercent: number; serviceChargePercent: number };
  const cached = peekCache<BillingCache>("billing");
  const [openTables, setOpenTables] = useState<OpenTable[]>(cached?.openTables ?? []);
  const [invoices, setInvoices] = useState<InvoiceRow[]>(cached?.invoices ?? []);
  const [taxPercent, setTaxPercent] = useState(cached?.taxPercent ?? 0);
  const [serviceChargePercent, setServiceChargePercent] = useState(cached?.serviceChargePercent ?? 0);
  const [loading, setLoading] = useState(!cached);

  const [settling, setSettling] = useState<OpenTable | null>(null);
  const [discount, setDiscount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [notes, setNotes] = useState("");
  const [rewardId, setRewardId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [markServed, setMarkServed] = useState(false);
  // Cash — customer ne kitna diya, kitna wapas dena hai
  const [cashGiven, setCashGiven] = useState("");
  // Split — kai tareeke / kai log (null = ek hi tareeka)
  const [splitRows, setSplitRows] = useState<{ method: CounterMethod; amount: string }[] | null>(null);
  const [splitPeople, setSplitPeople] = useState("2");

  const fetchBilling = useCallback(async () => {
    try {
      const res = await fetch("/billiard/api/billing");
      const data = await res.json();
      if (data.success) {
        setOpenTables(data.data.openTables);
        setInvoices(data.data.invoices);
        setTaxPercent(data.data.taxPercent);
        setServiceChargePercent(data.data.serviceChargePercent);
        putCache("billing", data.data);
        // Dashboard ke "Open Tables" se ?settle=<sessionId> — us table ka bill seedha kholo (ek baar)
        const want = new URLSearchParams(window.location.search).get("settle");
        if (want) {
          const t = (data.data.openTables as OpenTable[]).find((x) => x.sessionId === want);
          window.history.replaceState(null, "", window.location.pathname);
          if (t) openSettleRef.current?.(t);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Har 15 sec — tab chhupa ho toh band
  usePolling(fetchBilling, 15000);

  // fetchBilling (useCallback, deps []) se openSettle tak pahunchne ke liye
  const openSettleRef = useRef<((t: OpenTable) => void) | null>(null);
  const openSettle = (table: OpenTable) => {
    setSettling(table);
    setDiscount("");
    setPaymentMethod("CASH");
    setNotes("");
    setRewardId(null);
    setMarkServed(false);
    setCashGiven("");
    setSplitRows(null);
    setSplitPeople("2");
  };
  openSettleRef.current = openSettle;

  // Live preview — server bhi same formula use karta hai
  // Online paid orders pe discount/service charge nahi — sirf baaki (counter) hisse pe
  const bill = (() => {
    const a = settling?.amounts || { paidSubtotal: 0, paidTax: 0, paidTotal: 0, unpaidSubtotal: 0 };
    // Loyalty reward ki chhoot bhi discount mein judti hai
    const rewardOff = settling?.loyalty?.available.find((r) => r.id === rewardId)?.discount ?? 0;
    // Offer ki chhoot order pe pehle hi kat chuki — baaki discount uske baad
    const offer = a.offerDiscount ?? 0;
    const base = round2(a.unpaidSubtotal - (a.unpaidOffer ?? 0));
    const d = Math.min(Math.max(parseFloat(discount) || 0, 0) + rewardOff, base);
    const taxable = base - d;
    const sc = round2((taxable * serviceChargePercent) / 100);
    const delivery = round2(settling?.deliveryCharge ?? 0);
    const dueTax = round2(((taxable + sc + delivery) * taxPercent) / 100);
    const due = round2(taxable + sc + delivery + dueTax);
    return {
      subtotal: round2(a.paidSubtotal + a.unpaidSubtotal),
      discount: d,
      // Settle pe sirf haath ka discount bhejo — reward ki chhoot server khud jodta hai (pehle dono jud ke reward do baar katta tha)
      manualDiscount: round2(Math.max(0, d - rewardOff)),
      offer,
      serviceCharge: sc,
      delivery,
      tax: round2(a.paidTax + dueTax),
      paidOnline: a.paidTotal,
      due,
      total: round2(a.paidTotal + due),
    };
  })();

  // Split ke hisse — jod baaki rakam ke barabar ho tabhi settle
  const splitParts = splitRows?.map((r) => ({ method: r.method, amount: round2(parseFloat(r.amount) || 0) })) ?? null;
  const splitLeft = splitParts ? round2(bill.due - splitParts.reduce((a, p) => a + p.amount, 0)) : 0;
  const splitOk = !splitParts || (splitParts.every((p) => p.amount > 0) && Math.abs(splitLeft) <= 0.5);
  const splitEqual = () => {
    const n = Math.min(20, Math.max(2, parseInt(splitPeople) || 2));
    setSplitRows(splitEqually(bill.due, n).map((a, i) => ({ method: splitRows?.[i]?.method ?? "CASH", amount: a.toFixed(2) })));
  };

  const handleSettle = async () => {
    if (!settling) return;
    setSaving(true);
    try {
      const res = await fetch("/billiard/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: settling.sessionId,
          discount: bill.manualDiscount,
          // Ek hi hissa bacha toh seedha wahi tareeka; 2+ = split
          paymentMethod: splitParts?.length ? (splitParts.length === 1 ? splitParts[0].method : mainMethod(splitParts)) : paymentMethod,
          payments: splitParts && splitParts.length > 1 ? splitParts : undefined,
          notes: notes || undefined,
          rewardId: rewardId || undefined,
          markServed,
        }),
      });
      const data = await res.json();
      if (data.success) {
        const sessionId = settling.sessionId;
        setSettling(null);
        fetchBilling();
        if (data.data.invoice) {
          const url = `/billiard/print/bill/${sessionId}?autoprint=1`;
          const inv = data.data.invoice;
          // Bluetooth printer juda ho toh usi pe (setting on ho tab); warna print page — popup blocker ne roka toh button
          const bt = !!printerName();
          if (bt && getPrinterSettings().autoBill) printBill(sessionId);
          const win = bt ? null : window.open(url, "_blank");
          toast.success(`Bill ${inv.invoiceNumber} settled — table is free`, {
            action: { label: "WhatsApp bill", onClick: () => sendBillOnWhatsApp(inv.id, inv.customerPhone) },
            ...(win ? {} : { cancel: { label: "Print", onClick: () => printBill(sessionId) } }),
            duration: 12000,
          });
        } else {
          toast.success("Table closed");
        }
      } else {
        toast.error(data.error || "Could not settle the bill");
        // Orders badal gaye the — fresh data lao
        if (res.status === 409) {
          setSettling(null);
          fetchBilling();
        }
      }
    } catch {
      toast.error("Network problem — the bill was not settled. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Settle modal shortcuts: Esc band, Enter settle, 1-4 payment method (input mein type karte waqt nahi — galti se settle na ho)
  const settleRef = useRef(handleSettle);
  settleRef.current = handleSettle;
  const canSettle =
    !!settling && !saving && !(settling.pendingInKitchen > 0 && !markServed) && settling.awaitingVerification === 0 && (bill.due === 0 || splitOk);
  useEffect(() => {
    if (!settling) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "Escape") setSettling(null);
      else if (e.key === "Enter" && !typing && canSettle && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        settleRef.current();
      } else if (!typing && !splitRows && ["1", "2", "3", "4"].includes(e.key)) {
        setPaymentMethod(PAYMENT_METHODS[Number(e.key) - 1].key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settling, canSettle, splitRows]);

  const formatTime = (date: string) =>
    new Date(date).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });

  const todayRevenue = invoices.reduce((sum, i) => sum + i.total, 0);
  // Split bill — har hissa apne tareeke mein; online pe aaya hissa ONLINE
  const byMethod = invoices.reduce<Record<string, number>>((acc, i) => {
    const parts = i.parts ?? [{ method: i.paymentMethod || "OTHER", amount: i.total }];
    let counter = 0;
    for (const p of parts) {
      acc[p.method] = (acc[p.method] || 0) + p.amount;
      counter += p.amount;
    }
    if (i.total - counter > 0.5) acc.ONLINE = (acc.ONLINE || 0) + (i.total - counter);
    return acc;
  }, {});

  if (loading) return <PageSkeleton />;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Billing</h1>
      <p className="text-gray-500 mb-6">Generate bills, collect payments and free up tables</p>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Today&apos;s Collection</p>
          <p className="text-2xl font-bold text-green-600">₹{todayRevenue.toFixed(0)}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Bills Today</p>
          <p className="text-2xl font-bold text-gray-900">{invoices.length}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Open Tables</p>
          <p className="text-2xl font-bold text-[#1558B0]">{openTables.length}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Cash / UPI / Card</p>
          <p className="text-sm font-semibold text-gray-900 mt-2">
            ₹{(byMethod.CASH || 0).toFixed(0)} / ₹{(byMethod.UPI || 0).toFixed(0)} / ₹
            {(byMethod.CARD || 0).toFixed(0)}
          </p>
        </div>
      </div>

      {/* Open Tables */}
      <h2 className="font-semibold text-gray-900 mb-3">Open Tables</h2>
      {openTables.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center mb-8">
          <p className="text-3xl mb-2"><Armchair className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">No tables are occupied right now</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
          {openTables.map((t) => (
            <div key={t.sessionId} className="bg-white rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between mb-2 gap-2">
                <span className="font-bold text-lg"><TableIcon type={t.orderType} /> {t.tableLabel}</span>
                <span className="text-xs text-gray-400">since {formatTime(t.startedAt)}</span>
              </div>
              {t.customerName && (
                <p className="text-sm text-gray-600 mb-2">
                  <UserRound className="w-4 h-4" aria-hidden="true" /> {t.customerName} {t.customerPhone && `• ${t.customerPhone}`}
                </p>
              )}
              <p className="text-sm text-gray-500 mb-1">
                {t.orders.length} order{t.orders.length !== 1 && "s"} • {t.items.length} items
              </p>
              {t.pendingInKitchen > 0 && (
                <p className="text-xs text-yellow-700 bg-yellow-50 rounded px-2 py-1 mb-2">
                  <Hourglass className="w-4 h-4" aria-hidden="true" /> {t.pendingInKitchen} order(s) in the kitchen
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between mt-3 gap-2">
                <span className="font-bold text-lg">
                  ₹{t.preview.total.toFixed(0)}
                  {t.preview.paidOnline > 0 && (
                    <span className="block text-xs font-medium text-green-600">
                      ₹{t.preview.paidOnline.toFixed(0)} paid online
                    </span>
                  )}
                </span>
                <button
                  onClick={() => openSettle(t)}
                  className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm transition"
                >
                  {t.items.length === 0 ? "Close Table" : <><ReceiptText className="w-4 h-4" aria-hidden="true" /> Settle Bill</>}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Today's Invoices */}
      <h2 className="font-semibold text-gray-900 mb-3">Today&apos;s Bills</h2>
      {invoices.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center">
          <p className="text-3xl mb-2"><ReceiptText className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">No bills generated today</p>
        </div>
      ) : (
        <>
        {/* Phone pe cards — table side-scroll nahi */}
        <div className="md:hidden space-y-2">
          {invoices.map((inv) => (
            <div key={inv.id} className="bg-white rounded-xl border p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-gray-900">
                  {inv.invoiceNumber} <span className="font-normal text-sm text-gray-500">· <Armchair className="w-4 h-4" aria-hidden="true" /> {inv.tableLabel || "—"}</span>
                </p>
                <p className="text-xs text-gray-500 truncate">
                  {formatTime(inv.createdAt)} · {inv.paymentLabel || inv.paymentMethod || "—"}
                  {inv.customerName ? ` · ${inv.customerName}` : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-semibold">₹{inv.total.toFixed(0)}</p>
                <div className="flex gap-3 justify-end">
                  <button onClick={() => sendBillOnWhatsApp(inv.id, inv.customerPhone)} className="text-sm text-emerald-700 font-medium">
                    <WhatsAppIcon className="w-4 h-4 inline" /> Send
                  </button>
                  <a href={`/billiard/print/bill/${inv.sessionId}`} target="_blank" className="text-sm text-[#1E6FD9] font-medium">
                    <Printer className="w-4 h-4" aria-hidden="true" /> Print
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="hidden md:block bg-white rounded-xl border overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                {["Bill No.", "Table", "Customer", "Payment", "Total", "Time", ""].map((h) => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-bold text-gray-900">{inv.invoiceNumber}</td>
                  <td className="px-5 py-3 text-sm"><Armchair className="w-4 h-4" aria-hidden="true" /> {inv.tableLabel || "—"}</td>
                  <td className="px-5 py-3 text-sm text-gray-600">{inv.customerName || "—"}</td>
                  <td className="px-5 py-3 text-sm">{inv.paymentLabel || inv.paymentMethod || "—"}</td>
                  <td className="px-5 py-3 text-sm font-medium">₹{inv.total.toFixed(2)}</td>
                  <td className="px-5 py-3 text-sm text-gray-500">{formatTime(inv.createdAt)}</td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    <button onClick={() => sendBillOnWhatsApp(inv.id, inv.customerPhone)} className="text-sm text-emerald-700 hover:text-emerald-800 font-medium mr-4">
                      <WhatsAppIcon className="w-4 h-4 inline" /> WhatsApp
                    </button>
                    <a
                      href={`/billiard/print/bill/${inv.sessionId}`}
                      target="_blank"
                      className="text-sm text-[#1E6FD9] hover:text-[#1558B0] font-medium"
                    >
                      <Printer className="w-4 h-4" aria-hidden="true" /> Print
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {/* Settle Modal */}
      {settling && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex flex-wrap justify-between mb-4 gap-2">
              <h2 className="text-xl font-bold">Bill — <TableIcon type={settling.orderType} /> {settling.tableLabel}</h2>
              <button onClick={() => setSettling(null)} aria-label="Close" className="text-gray-400 text-xl w-10 h-10 -mr-2 -mt-2"><X className="w-4 h-4" aria-hidden="true" /> </button>
            </div>

            {settling.orderType === "DELIVERY" && settling.deliveryAddress && (
              <p className="text-sm text-gray-700 bg-gray-50 border rounded-lg p-3 mb-4 flex gap-2">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-500" aria-hidden="true" />
                <span>{settling.deliveryAddress}</span>
              </p>
            )}

            {settling.pendingInKitchen > 0 && (
              <div className="text-sm text-red-700 bg-red-50 rounded-lg p-3 mb-4">
                <p><TriangleAlert className="w-4 h-4" aria-hidden="true" /> {settling.pendingInKitchen} order(s) still marked as in the kitchen.</p>
                <label className="flex items-center gap-2 mt-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-5 h-5"
                    checked={markServed}
                    onChange={(e) => setMarkServed(e.target.checked)}
                  />
                  Food is served — mark them done and settle
                </label>
              </div>
            )}

            {settling.awaitingVerification > 0 && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-4">
                <CreditCard className="w-4 h-4" aria-hidden="true" /> A UPI payment for this table is waiting for verification. Confirm it from Live
                Orders first.
              </p>
            )}

            {settling.items.length === 0 ? (
              <p className="text-sm text-gray-500 mb-4">
                All orders for this table were cancelled. Close the table?
              </p>
            ) : (
              <>
                <div className="border-t border-b py-3 mb-3 max-h-60 overflow-y-auto">
                  {settling.items.map((item, i) => (
                    <div key={i}>
                    {/* Ek se zyada round ho toh har round ka chhota heading */}
                    {settling.items.some((x) => (x.round ?? 1) > 1) && item.round !== settling.items[i - 1]?.round && (
                      <p className={`text-[11px] font-bold uppercase tracking-wide mb-1 ${(item.round ?? 1) > 1 ? "text-orange-700 mt-2" : "text-gray-500"}`}>
                        {(item.round ?? 1) > 1 ? `Round ${item.round} · extra order` : "Round 1"}
                      </p>
                    )}
                    <div className="flex flex-wrap justify-between text-sm mb-1 gap-2">
                      <span>
                        {item.quantity}× {item.name} {item.variant ? `(${item.variant})` : ""}
                        {item.addons.length > 0 && (
                          <span className="text-gray-400"> + {item.addons.join(", ")}</span>
                        )}
                      </span>
                      <span>
                        {item.paidOnline && <span className="text-xs text-green-600 mr-1"><Check className="w-4 h-4" aria-hidden="true" /> paid</span>}
                        ₹{item.total.toFixed(2)}
                      </span>
                    </div>
                    </div>
                  ))}
                </div>

                {settling.loyalty && (
                  <div className="rounded-lg border border-[#CFE3F9] bg-[#F6FAFF] p-3 mb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0B2545]">
                        {settling.loyalty.stampIcon} {settling.loyalty.cardName}: {settling.loyalty.stamps}/{settling.loyalty.size}
                      </p>
                      <p className="text-xs text-[#5B6B82]">
                        {bill.total >= settling.loyalty.minBillAmount ? "+1 stamp on this bill" : `No stamp under ₹${settling.loyalty.minBillAmount}`}
                      </p>
                    </div>
                    {settling.loyalty.available.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {settling.loyalty.available.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => setRewardId(rewardId === r.id ? null : r.id)}
                            className={`text-xs font-semibold rounded-lg px-3 py-1.5 border transition ${
                              rewardId === r.id
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            <Gift className="w-4 h-4" aria-hidden="true" /> {rewardId === r.id ? "Applied" : "Apply"}: {r.title} {r.discount > 0 ? `(−₹${r.discount.toFixed(0)})` : "(give by hand)"}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Discount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Note (optional)</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
                    />
                  </div>
                </div>

                <div className="space-y-1 text-sm mb-4">
                  <div className="flex flex-wrap justify-between gap-2"><span className="text-gray-500">Subtotal</span><span>₹{bill.subtotal.toFixed(2)}</span></div>
                  {bill.offer > 0 && (
                    <div className="flex flex-wrap justify-between text-green-600 gap-2">
                      <span>Offer{settling.amounts.offerNames?.length ? ` (${settling.amounts.offerNames.join(", ")})` : ""}</span>
                      <span>−₹{bill.offer.toFixed(2)}</span>
                    </div>
                  )}
                  {bill.discount > 0 && (
                    <div className="flex flex-wrap justify-between text-green-600 gap-2"><span>Discount</span><span>−₹{bill.discount.toFixed(2)}</span></div>
                  )}
                  {bill.delivery > 0 && (
                    <div className="flex flex-wrap justify-between gap-2"><span className="text-gray-500">Delivery charge</span><span>₹{bill.delivery.toFixed(2)}</span></div>
                  )}
                  {bill.serviceCharge > 0 && (
                    <div className="flex flex-wrap justify-between gap-2"><span className="text-gray-500">Service Charge ({serviceChargePercent}%)</span><span>₹{bill.serviceCharge.toFixed(2)}</span></div>
                  )}
                  <div className="flex flex-wrap justify-between gap-2"><span className="text-gray-500">GST ({taxPercent}%)</span><span>₹{bill.tax.toFixed(2)}</span></div>
                  <div className="flex flex-wrap justify-between font-bold text-base pt-2 border-t mt-2 gap-2">
                    <span>Total</span><span>₹{bill.total.toFixed(2)}</span>
                  </div>
                  {bill.paidOnline > 0 && (
                    <>
                      <div className="flex flex-wrap justify-between text-green-600 gap-2"><span>Paid online</span><span>−₹{bill.paidOnline.toFixed(2)}</span></div>
                      <div className="flex flex-wrap justify-between font-bold text-base gap-2"><span>Amount Due</span><span>₹{bill.due.toFixed(2)}</span></div>
                    </>
                  )}
                </div>

                {bill.due > 0 && splitRows && (
                  <div className="rounded-xl border border-[#CFE3F9] bg-[#F6FAFF] p-3 mb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <p className="text-sm font-semibold text-[#0B2545] flex items-center gap-1.5"><Split className="w-4 h-4" aria-hidden="true" /> Split payment</p>
                      <button type="button" onClick={() => setSplitRows(null)} className="text-xs text-gray-500 hover:text-gray-800 underline">Single payment</button>
                    </div>
                    {/* Barabar baanto — kitne log */}
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <Users className="w-4 h-4 text-gray-500" aria-hidden="true" />
                      <span className="text-xs text-gray-600">Split equally between</span>
                      <input type="number" min={2} max={20} value={splitPeople} onChange={(e) => setSplitPeople(e.target.value)} aria-label="Number of people" className="w-16 px-2 py-1.5 border rounded-lg text-sm" />
                      <span className="text-xs text-gray-600">people</span>
                      <button type="button" onClick={splitEqual} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#CFE3F9] text-[#1558B0] hover:border-[#1E6FD9]">Apply</button>
                    </div>
                    <div className="space-y-2">
                      {splitRows.map((r, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-xs text-gray-400 w-4 shrink-0">{idx + 1}</span>
                          <div className="flex rounded-lg border bg-white overflow-hidden shrink-0" role="group" aria-label={`Payment ${idx + 1} method`}>
                            {PAYMENT_METHODS.map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => setSplitRows(splitRows.map((x, i) => (i === idx ? { ...x, method: m.key as CounterMethod } : x)))}
                                className={`px-2 py-1.5 text-xs font-medium ${r.method === m.key ? "bg-[#1E6FD9] text-white" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            value={r.amount}
                            aria-label={`Payment ${idx + 1} amount`}
                            onChange={(e) => setSplitRows(splitRows.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))}
                            className="min-w-0 flex-1 px-2 py-1.5 border rounded-lg text-sm"
                          />
                          {splitRows.length > 1 && (
                            <button type="button" onClick={() => setSplitRows(splitRows.filter((_, i) => i !== idx))} aria-label={`Remove payment ${idx + 1}`} className="w-8 h-8 shrink-0 rounded-lg text-red-600 hover:bg-red-50 flex items-center justify-center">
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                      <button
                        type="button"
                        disabled={splitRows.length >= 12}
                        onClick={() => setSplitRows([...splitRows, { method: "UPI", amount: splitLeft > 0 ? splitLeft.toFixed(2) : "" }])}
                        className="text-xs font-semibold text-[#1558B0] inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add payment
                      </button>
                      <span className={`text-sm font-semibold ${Math.abs(splitLeft) <= 0.5 ? "text-green-700" : "text-red-600"}`}>
                        {Math.abs(splitLeft) <= 0.5 ? "✓ Adds up to the bill" : splitLeft > 0 ? `₹${splitLeft.toFixed(2)} left` : `₹${(-splitLeft).toFixed(2)} too much`}
                      </span>
                    </div>
                  </div>
                )}
                {bill.due > 0 && !splitRows && (<>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs text-gray-500">Payment method</p>
                  <button
                    type="button"
                    onClick={() => setSplitRows([{ method: paymentMethod as CounterMethod, amount: "" }, { method: "UPI", amount: "" }])}
                    className="text-xs font-semibold text-[#1558B0] inline-flex items-center gap-1 hover:underline"
                  >
                    <Split className="w-3.5 h-3.5" aria-hidden="true" /> Split payment
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                  {PAYMENT_METHODS.map((m, i) => (
                    <button
                      key={m.key}
                      onClick={() => setPaymentMethod(m.key)}
                      title={`Shortcut: ${i + 1}`}
                      className={`py-3 rounded-lg text-sm font-medium border transition ${
                        paymentMethod === m.key
                          ? "bg-[#1E6FD9] text-white border-[#1E6FD9]"
                          : "bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {"icon" in m && m.icon && <m.icon className="w-4 h-4 mr-1" aria-hidden="true" />}{m.label}
                    </button>
                  ))}
                </div>
                {paymentMethod === "CASH" && (
                  <div className="flex items-center gap-3 mb-4">
                    <label className="text-sm text-gray-600 shrink-0" htmlFor="cash-given">Cash received ₹</label>
                    <input
                      id="cash-given"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={cashGiven}
                      onChange={(e) => setCashGiven(e.target.value)}
                      placeholder={bill.due.toFixed(0)}
                      className="w-28 px-3 py-2 border rounded-lg text-sm"
                    />
                    {parseFloat(cashGiven) > 0 && (
                      <span className={`text-sm font-semibold ${parseFloat(cashGiven) >= bill.due ? "text-green-700" : "text-red-600"}`}>
                        {parseFloat(cashGiven) >= bill.due
                          ? `Return ₹${(parseFloat(cashGiven) - bill.due).toFixed(0)}`
                          : `Short ₹${(bill.due - parseFloat(cashGiven)).toFixed(0)}`}
                      </span>
                    )}
                  </div>
                )}
                </>)}
                {bill.due > 0 && (
                  <a
                    href={`/billiard/print/bill/${settling.sessionId}?autoprint=1${bill.discount > 0 ? `&discount=${bill.discount}` : ""}`}
                    onClick={(e) => {
                      if (printerName()) {
                        e.preventDefault();
                        printBill(settling.sessionId, bill.discount);
                      }
                    }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-center text-sm text-[#1558B0] border border-[#CFE3F9] rounded-lg py-2.5 mb-3 hover:bg-[#F6FAFF]"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" /> Print bill for customer (before payment)
                  </a>
                )}
              </>
            )}

            <button
              onClick={handleSettle}
              disabled={!canSettle}
              className="w-full py-3 bg-green-500 hover:bg-green-600 disabled:bg-gray-300 text-white font-bold rounded-xl transition"
            >
              {saving
                ? "Saving..."
                : settling.items.length === 0
                ? "Close Table"
                : bill.due === 0
                ? "Fully paid online — Close Table"
                : `Collected ₹${bill.due.toFixed(0)}${splitRows && splitRows.length > 1 ? " (split)" : ""} — Close Table`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
