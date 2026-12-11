"use client";
import { useState, useEffect, useRef } from "react";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";
import { WinBack } from "./winback";

interface Customer {
  id: string;
  name: string | null;
  phone: string | null;
  totalOrders: number;
  totalSpend: string | number;
}

export default function CustomersPage() {
  type CustomersCache = { data: Customer[]; total: number; nextCursor: string | null };
  const cached = peekCache<CustomersCache>("customers");
  const [customers, setCustomers] = useState<Customer[]>(cached?.data ?? []);
  const [total, setTotal] = useState(cached?.total ?? 0);
  const [nextCursor, setNextCursor] = useState<string | null>(cached?.nextCursor ?? null);
  const [query, setQuery] = useState("");
  // DPDP — grahak ka data hatana (sirf owner / manager; server batata hai)
  const [canDelete, setCanDelete] = useState(false);
  // "All" ya "Win back" (purane customer wapas bulao)
  const [tab, setTab] = useState<"all" | "winback">("all");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "winback") setTab("winback");
  }, []);
  const [loading, setLoading] = useState(!cached);
  const [loadingMore, setLoadingMore] = useState(false);
  // Purani search ka jawab baad mein aaye toh ignore
  const requestId = useRef(0);

  const load = async (q: string, cursor: string | null) => {
    const id = ++requestId.current;
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (cursor) params.set("cursor", cursor);
    const res = await fetch(`/billiard/api/customers?${params}`);
    const data = await res.json();
    if (id !== requestId.current || !data.success) return;
    setCustomers((prev) => (cursor ? [...prev, ...data.data] : data.data));
    setTotal(data.total);
    setNextCursor(data.nextCursor);
    setCanDelete(!!data.canDelete);
    if (!q && !cursor) putCache("customers", { data: data.data, total: data.total, nextCursor: data.nextCursor });
  };

  // Search — typing rukne ke 300ms baad (har key pe request nahi)
  useEffect(() => {
    const t = setTimeout(() => {
      load(query.trim(), null).finally(() => setLoading(false));
    }, query ? 300 : 0);
    return () => clearTimeout(t);
  }, [query]);

  const removeCustomer = async (c: Customer) => {
    const ok = await confirmDialog(
      `Delete ${c.name || "this customer"}${c.phone ? ` (${c.phone})` : ""}? Their name, phone and loyalty card are removed. Bills already made stay as they are. This cannot be undone.`,
      { confirmLabel: "Delete", danger: true }
    );
    if (!ok) return;
    const res = await fetch(`/billiard/api/customers?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.success) return toast.error(j?.error || "Could not delete the customer");
    toast.success("Customer deleted");
    setCustomers((prev) => prev.filter((x) => x.id !== c.id));
    setTotal((t) => Math.max(0, t - 1));
    putCache("customers", null);
  };

  const loadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    await load(query.trim(), nextCursor).finally(() => setLoadingMore(false));
  };

  if (loading) {
    return <PageSkeleton />;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Customers</h1>
      <div className="flex gap-2 my-4">
        {([["all", "All customers"], ["winback", "Win back"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`h-10 px-4 rounded-lg text-sm font-semibold transition ${tab === k ? "bg-[#1E6FD9] text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === "winback" ? <WinBack /> : <>
      <p className="text-gray-500 mb-4">{total} customers found</p>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or phone"
        className="w-full max-w-sm border rounded-lg px-3 py-2 text-sm mb-4"
      />

      {customers.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center">
          <p className="text-3xl mb-3"><Users className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">{query ? "No customers match your search" : "No customers yet"}</p>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left px-3 sm:px-5 py-3 text-xs font-semibold text-gray-500">Name</th>
                  <th className="text-left px-3 sm:px-5 py-3 text-xs font-semibold text-gray-500">Phone</th>
                  <th className="text-left px-3 sm:px-5 py-3 text-xs font-semibold text-gray-500">Orders</th>
                  <th className="text-left px-3 sm:px-5 py-3 text-xs font-semibold text-gray-500">Spend</th>
                  {canDelete && <th className="px-3 py-3"><span className="sr-only">Delete</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-3 sm:px-5 py-3 font-medium">{c.name || "Walk-in"}</td>
                    <td className="px-3 sm:px-5 py-3 text-sm text-gray-600">{c.phone || "-"}</td>
                    <td className="px-3 sm:px-5 py-3 text-sm">{c.totalOrders}</td>
                    <td className="px-3 sm:px-5 py-3 text-sm font-medium">₹{Number(c.totalSpend).toFixed(0)}</td>
                    {canDelete && (
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeCustomer(c)}
                          aria-label={`Delete ${c.name || "customer"}`}
                          title="Delete customer data"
                          className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {nextCursor && (
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="mt-4 px-4 py-2 text-sm font-medium border rounded-lg bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              {loadingMore ? "Loading..." : `Load more (${customers.length} of ${total})`}
            </button>
          )}
        </>
      )}
      </>}
    </div>
  );
}
