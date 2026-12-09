"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MessageCircle, Phone } from "lucide-react";
import { CONTACT_BUSINESSES, CONTACT_BUSINESS_LABEL, CONTACT_STATUSES, type ContactBusiness } from "@/lib/contact";
// Purane / Indian number 10 ank (aage 91), videshi "+977..." — call aur WhatsApp dono ke liye poora number
import { intlDigits } from "@/lib/phone-countries";

interface Enquiry {
  id: string;
  name: string;
  phone: string;
  business: ContactBusiness | null;
  restaurant: string | null;
  topic: string;
  message: string;
  status: (typeof CONTACT_STATUSES)[number];
  createdAt: string;
}

const statusStyle: Record<Enquiry["status"], string> = {
  NEW: "bg-blue-100 text-blue-700",
  CONTACTED: "bg-amber-100 text-amber-800",
  CLOSED: "bg-gray-100 text-gray-600",
};
const statusLabel: Record<Enquiry["status"], string> = { NEW: "New", CONTACTED: "Contacted", CLOSED: "Closed" };
const fmt = (d: string) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

// Website ke "Contact Us" se aayi requests — call/WhatsApp karo, status badlo
export default function AdminEnquiries() {
  const [items, setItems] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | Enquiry["status"]>("NEW");
  const [biz, setBiz] = useState<"ALL" | ContactBusiness>("ALL");

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/enquiries")).json();
      if (j.success) setItems(j.data);
      else toast.error(j.error);
    } catch {
      toast.error("Could not load enquiries");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (id: string, status: Enquiry["status"]) => {
    const prev = items;
    setItems((list) => list.map((e) => (e.id === id ? { ...e, status } : e)));
    try {
      const j = await (await fetch("/api/admin/enquiries", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) })).json();
      if (!j.success) throw new Error(j.error);
      window.dispatchEvent(new Event("enquiries-changed"));
    } catch (e) {
      setItems(prev);
      toast.error(e instanceof Error && e.message ? e.message : "Could not update");
    }
  };

  const shown = items.filter((e) => (filter === "ALL" || e.status === filter) && (biz === "ALL" || e.business === biz));
  const countOf = (s: Enquiry["status"]) => items.filter((e) => e.status === s).length;

  return (
    <div>
      <h1 className="text-2xl font-bold text-[#0B2545] mb-1">Enquiries</h1>
      <p className="text-gray-500 mb-5">Requests sent from the “Contact Us” button on the website.</p>

      <div className="flex flex-wrap gap-2 mb-4">
        {(["NEW", "CONTACTED", "CLOSED", "ALL"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-4 h-9 rounded-full text-sm font-medium border transition ${filter === s ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700 hover:bg-gray-50"}`}
          >
            {s === "ALL" ? `All (${items.length})` : `${statusLabel[s]} (${countOf(s)})`}
          </button>
        ))}
        <select value={biz} onChange={(e) => setBiz(e.target.value as typeof biz)} aria-label="Business" className="h-9 px-3 rounded-full border text-sm bg-white">
          <option value="ALL">All businesses</option>
          {CONTACT_BUSINESSES.map((b) => (
            <option key={b} value={b}>
              {CONTACT_BUSINESS_LABEL[b]}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="bg-white rounded-xl border p-8 text-center text-gray-500">No enquiries here.</p>
      ) : (
        <div className="grid gap-3">
          {shown.map((e) => (
            <div key={e.id} className="bg-white rounded-xl border p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#0B2545]">
                    {e.name}
                    {e.restaurant && <span className="font-normal text-gray-500"> · {e.restaurant}</span>}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {e.business && <span className="font-semibold text-[#1E6FD9]">{CONTACT_BUSINESS_LABEL[e.business]} · </span>}
                    {e.topic} · {fmt(e.createdAt)}
                  </p>
                </div>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusStyle[e.status]}`}>{statusLabel[e.status]}</span>
              </div>
              <p className="mt-3 text-sm text-gray-800 whitespace-pre-wrap break-words">{e.message}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <a href={`tel:+${intlDigits(e.phone)}`} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold">
                  <Phone className="w-4 h-4" aria-hidden="true" /> {e.phone}
                </a>
                <a
                  href={`https://wa.me/${intlDigits(e.phone)}?text=${encodeURIComponent(`Hi ${e.name}, this is AADANT28. Thanks for contacting us!`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp
                </a>
                <select
                  value={e.status}
                  onChange={(ev) => setStatus(e.id, ev.target.value as Enquiry["status"])}
                  aria-label="Status"
                  className="h-10 px-3 rounded-lg border text-sm bg-white ml-auto"
                >
                  {CONTACT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
