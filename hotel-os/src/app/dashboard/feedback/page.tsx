"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, MessageSquareHeart, Phone, Star } from "lucide-react";
import Link from "next/link";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";

interface Row {
  id: string;
  rating: number;
  comment: string | null;
  guestName: string | null;
  guestPhone: string | null;
  status: "NEW" | "SEEN";
  createdAt: string;
  stay: { bookingId: string; number: string; room: string } | null;
}
interface Data {
  stats: { total: number; average: number | null; byStar: { star: number; count: number }[]; unreadLow: number };
  rows: Row[];
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex" aria-label={`${n} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`w-4 h-4 ${i <= n ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} aria-hidden="true" />
      ))}
    </span>
  );
}

// Hotel guest feedback — check-out ke baad ki rating. Buri (1-3★) upar, guest ko call karo, "padh liya" karo
export default function FeedbackPage() {
  const [low, setLow] = useState(false);
  const [data, setData] = useState<Data | null>(peekCache<Data>("hotel-feedback") ?? null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async (onlyLow: boolean) => {
    const res = await fetch(`/hotel/api/feedback${onlyLow ? "?low=1" : ""}`);
    const j = await res.json();
    if (!j.success) return toast.error(j.error || "Could not load feedback");
    setData(j.data);
    if (!onlyLow) putCache("hotel-feedback", j.data);
  };
  useEffect(() => {
    load(low);
  }, [low]);

  const mark = async (r: Row, status: Row["status"]) => {
    setBusy(r.id);
    const res = await fetch("/hotel/api/feedback", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, status }) });
    const j = await res.json();
    setBusy(null);
    if (!j.success) return toast.error(j.error || "Could not update");
    load(low);
  };

  if (!data) return <PageSkeleton />;
  const { stats } = data;

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Feedback</h1>
      <p className="text-sm text-gray-500 mb-5">
        Guests rate their stay from the review link or bill link you send after check-out. 4–5★ guests are asked to rate you on Google; 1–3★ feedback comes only here.
      </p>

      <div className="grid sm:grid-cols-3 gap-3 mb-5">
        <div className="bg-white rounded-xl border p-4">
          <p className="text-sm text-gray-500">Average (90 days)</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{stats.average ?? "—"}<span className="text-base text-gray-400"> / 5</span></p>
          <p className="text-xs text-gray-500">{stats.total} rating{stats.total === 1 ? "" : "s"}</p>
        </div>
        <div className="bg-white rounded-xl border p-4 sm:col-span-2">
          {stats.byStar.map((s) => (
            <div key={s.star} className="flex items-center gap-2 text-sm">
              <span className="w-6 text-gray-600">{s.star}★</span>
              <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                <span className={`block h-full ${s.star >= 4 ? "bg-emerald-500" : s.star === 3 ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${stats.total ? (s.count / stats.total) * 100 : 0}%` }} />
              </span>
              <span className="w-8 text-right text-gray-600">{s.count}</span>
            </div>
          ))}
        </div>
      </div>

      <div role="tablist" className="flex gap-2 mb-3">
        {[
          { v: false, label: "All" },
          { v: true, label: `Needs attention${stats.unreadLow ? ` (${stats.unreadLow})` : ""}` },
        ].map((t) => (
          <button key={t.label} role="tab" aria-selected={low === t.v} onClick={() => setLow(t.v)}
            className={`h-9 px-3 rounded-lg border text-sm font-medium ${low === t.v ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white hover:bg-gray-50"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {data.rows.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center text-gray-500">
          <MessageSquareHeart className="w-10 h-10 mx-auto text-gray-300 mb-2" aria-hidden="true" />
          No feedback yet. After check-out, send the review link from the room board (WhatsApp to send).
        </div>
      ) : (
        <ul className="space-y-2">
          {data.rows.map((r) => (
            <li key={r.id} className={`bg-white rounded-xl border p-4 ${r.rating <= 3 && r.status === "NEW" ? "border-red-200 bg-red-50/40" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Stars n={r.rating} />
                  <span className="font-medium text-gray-900">{r.guestName || "Guest"}</span>
                  {r.stay && <Link href={`/dashboard/bookings/${r.stay.bookingId}`} className="text-xs text-[#1558B0] underline">{r.stay.number} · Room {r.stay.room}</Link>}
                </div>
                <span className="text-xs text-gray-500">{when(r.createdAt)}</span>
              </div>
              {r.comment && <p className="mt-2 text-sm text-gray-800 whitespace-pre-line">{r.comment}</p>}
              {r.rating <= 3 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.guestPhone && (
                    <a href={`tel:${r.guestPhone}`} className="h-9 px-3 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5 hover:bg-gray-50">
                      <Phone className="w-4 h-4" aria-hidden="true" /> Call {r.guestPhone}
                    </a>
                  )}
                  {r.status === "NEW" ? (
                    <button disabled={busy === r.id} onClick={() => mark(r, "SEEN")} className="h-9 px-3 rounded-lg bg-[#1E6FD9] text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-60">
                      <Check className="w-4 h-4" aria-hidden="true" /> Mark as handled
                    </button>
                  ) : (
                    <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" aria-hidden="true" /> Handled</span>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
