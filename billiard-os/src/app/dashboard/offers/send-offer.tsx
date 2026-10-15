"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import { offerValueLabel, offerWhenLabel, type OfferRule } from "@/lib/offers";

interface Target {
  id: string;
  name: string | null;
  phone: string;
  totalOrders: number;
  lastVisit: string;
  sentAt: string | null;
}

const AUDIENCES = [
  ["all", "All customers"],
  ["regular", "Regulars (3+ visits)"],
  ["lapsed", "Not visited in 30 days"],
] as const;

const daysAgo = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

// Offer ko customers tak — owner ke apne WhatsApp se, ek tap per customer (free, koi API nahi)
export function SendOffer({ offer, onClose }: { offer: OfferRule; onClose: () => void }) {
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number][0]>("all");
  const [list, setList] = useState<Target[] | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setList(null);
    try {
      const j = await (await fetch(`/billiard/api/offers/send?offerId=${offer.id}&audience=${audience}`)).json();
      if (!j.success) return toast.error(j.error);
      setList(j.data.customers);
      setMessage(
        (m) =>
          m ||
          `Hi {name}! ${offer.name} at ${j.data.restaurantName}: ${offerValueLabel(offer)}${offer.minBill ? ` on orders above ₹${offer.minBill}` : ""} (${offerWhenLabel(offer)}). See you soon!`
      );
    } catch {
      toast.error("Could not load customers");
    }
  }, [offer, audience]);

  useEffect(() => {
    load();
  }, [load]);

  const send = (c: Target) => {
    const text = message.replaceAll("{name}", c.name?.split(" ")[0] || "there");
    window.open(`https://wa.me/91${c.phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    setList((l) => l && l.map((x) => (x.id === c.id ? { ...x, sentAt: new Date().toISOString() } : x)));
    fetch("/billiard/api/offers/send", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offerId: offer.id, customerId: c.id }) }).catch(() => {});
  };

  const notSent = list?.filter((c) => !c.sentAt).length ?? 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Send “{offer.name}” to customers</h2>
          <button onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100 shrink-0">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          {AUDIENCES.map(([k, l]) => (
            <button key={k} onClick={() => setAudience(k)} className={`h-9 px-3 rounded-full border text-sm font-semibold ${audience === k ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
              {l}
            </button>
          ))}
        </div>

        <label className="grid gap-1 text-sm font-medium mb-1">
          WhatsApp message
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={500} className="p-2 border rounded-lg text-sm font-normal" />
        </label>
        <p className="text-xs text-gray-500 mb-4">
          {"{name}"} = customer&apos;s first name. Sent from your own WhatsApp — tap Send for each customer. Only customers who agreed to be contacted are listed.
        </p>

        {list === null ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4 text-center">No customers in this group yet.</p>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-2">{list.length} customers · {notSent} not sent yet</p>
            <div className="grid gap-2">
              {list.map((c) => (
                <div key={c.id} className="border rounded-xl p-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 truncate text-sm">
                      {c.name || "Guest"} <span className="font-normal text-gray-500">· {c.phone}</span>
                    </p>
                    <p className="text-xs text-gray-500">{c.totalOrders} orders · last visit {daysAgo(c.lastVisit)} days ago</p>
                  </div>
                  {c.sentAt ? (
                    <button onClick={() => send(c)} className="text-xs font-semibold text-emerald-700 flex items-center gap-1 shrink-0" title="Send again">
                      <Check className="w-4 h-4" aria-hidden="true" /> Sent {fmt(c.sentAt)}
                    </button>
                  ) : (
                    <button onClick={() => send(c)} className="h-10 px-3 rounded-lg bg-[#25D366] hover:bg-[#1EBE5A] text-white text-sm font-semibold flex items-center gap-1.5 shrink-0">
                      <WhatsAppIcon className="w-4 h-4" /> Send
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
