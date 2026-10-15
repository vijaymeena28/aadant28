"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Pencil } from "lucide-react";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";

interface WinbackCustomer {
  id: string;
  name: string | null;
  phone: string;
  totalOrders: number;
  totalSpend: number;
  lastVisit: string;
  winbackSentAt: string | null;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const daysAgo = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

// "Purane customer wapas bulao" — X din se nahi aaye, ek tap mein owner ke apne WhatsApp se sandesh
export function WinBack() {
  const [days, setDays] = useState(30);
  const [list, setList] = useState<WinbackCustomer[]>([]);
  const [message, setMessage] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [savingMsg, setSavingMsg] = useState(false);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    try {
      const j = await (await fetch(`/billiard/api/customers/winback?days=${d}`)).json();
      if (j.success) {
        setList(j.data.customers);
        setMessage(j.data.message);
        setRestaurantName(j.data.restaurantName);
      } else toast.error(j.error);
    } catch {
      toast.error("Could not load customers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  const textFor = (c: WinbackCustomer) =>
    message.replaceAll("{name}", c.name?.split(" ")[0] || "there").replaceAll("{restaurant}", restaurantName);

  const send = (c: WinbackCustomer) => {
    window.open(`https://wa.me/91${c.phone}?text=${encodeURIComponent(textFor(c))}`, "_blank", "noopener");
    // Bhejne ka nishan — dobara galti se na jaaye
    setList((l) => l.map((x) => (x.id === c.id ? { ...x, winbackSentAt: new Date().toISOString() } : x)));
    fetch("/billiard/api/customers/winback", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: c.id }) }).catch(() => {});
  };

  const saveMessage = async () => {
    setSavingMsg(true);
    try {
      const j = await (await fetch("/billiard/api/customers/winback", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: draft }) })).json();
      if (!j.success) toast.error(j.error);
      else {
        setMessage(draft.trim());
        setEditing(false);
        toast.success("Message saved");
      }
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setSavingMsg(false);
    }
  };

  const pending = list.filter((c) => !c.winbackSentAt || daysAgo(c.winbackSentAt) >= days);

  return (
    <div>
      <div className="bg-white rounded-xl border p-4 sm:p-5 mb-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-sm font-medium text-gray-700">Not visited in</span>
          {[30, 60, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`h-9 px-3 rounded-full border text-sm font-semibold ${days === d ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
              {d} days
            </button>
          ))}
        </div>

        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">WhatsApp message</p>
            {!editing && (
              <button onClick={() => { setDraft(message); setEditing(true); }} className="text-sm font-semibold text-[#1E6FD9] flex items-center gap-1">
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
              </button>
            )}
          </div>
          {editing ? (
            <>
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={500} className="w-full p-2 border rounded-lg text-sm bg-white" />
              <p className="text-xs text-gray-500 mt-1">{"{name}"} = customer&apos;s first name, {"{restaurant}"} = your restaurant name.</p>
              <div className="flex gap-2 mt-2">
                <button onClick={saveMessage} disabled={savingMsg} className="h-9 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold disabled:opacity-60">{savingMsg ? "Saving…" : "Save"}</button>
                <button onClick={() => setEditing(false)} className="h-9 px-4 rounded-lg border text-sm font-semibold">Cancel</button>
              </div>
            </>
          ) : (
            <p className="text-sm text-gray-800">{message.replaceAll("{name}", "Rahul").replaceAll("{restaurant}", restaurantName)}</p>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Messages go from your own WhatsApp — no extra cost. If you promise a discount, give it in Billing when they show the message. Only customers who agreed to be contacted are listed.
        </p>
      </div>

      {loading ? (
        <p className="text-gray-500 text-sm">Loading…</p>
      ) : list.length === 0 ? (
        <p className="bg-white rounded-xl border p-8 text-center text-gray-500">Great — no regular customers have been away for {days}+ days.</p>
      ) : (
        <>
          <p className="text-sm text-gray-600 mb-2">
            {list.length} customer{list.length === 1 ? "" : "s"} · {pending.length} not messaged yet
          </p>
          <div className="grid gap-2">
            {list.map((c) => {
              const sent = c.winbackSentAt && daysAgo(c.winbackSentAt) < days;
              return (
                <div key={c.id} className="bg-white rounded-xl border p-3 sm:p-4 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 truncate">{c.name || "Guest"} <span className="font-normal text-gray-500 text-sm">· {c.phone}</span></p>
                    <p className="text-xs text-gray-500">
                      Last visit {daysAgo(c.lastVisit)} days ago · {c.totalOrders} order{c.totalOrders === 1 ? "" : "s"} · {inr(c.totalSpend)} spent
                    </p>
                  </div>
                  {sent ? (
                    <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1 shrink-0">
                      <Check className="w-4 h-4" aria-hidden="true" /> Sent {fmt(c.winbackSentAt!)}
                    </span>
                  ) : (
                    <button onClick={() => send(c)} className="h-10 px-3 rounded-lg bg-[#25D366] hover:bg-[#1EBE5A] text-white text-sm font-semibold flex items-center gap-1.5 shrink-0">
                      <WhatsAppIcon className="w-4 h-4" /> Send
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
