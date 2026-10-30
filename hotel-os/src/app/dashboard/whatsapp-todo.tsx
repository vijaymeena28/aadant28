"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { MessageCircle } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { api, shortDate } from "@/lib/hotel/ui";
import { sendWhatsApp } from "@/lib/hotel/wa-share";

// Room board pe — aaj kisko WhatsApp bhejna hai (haath se, free). Bheja / Skip → list se hat jaata hai.
type Kind = "confirm" | "reminder" | "review";
interface Item {
  bookingId: string;
  bookingNumber: string;
  guestName: string;
  roomNumber: string;
  checkIn: string;
  group: boolean;
}
interface Data {
  lists: { kind: Kind; items: Item[] }[];
  hasReviewLink: boolean;
  reviewWaiting: boolean;
}

const TITLE: Record<Kind, { title: string; hint: string }> = {
  confirm: { title: "New bookings", hint: "Booking confirmation" },
  reminder: { title: "Arriving tomorrow", hint: "Time, map and phone number" },
  review: { title: "Checked out", hint: "Ask for a Google review" },
};

export function WhatsAppTodo() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const r = await api<Data>("/hotel/api/whatsapp-todo");
    if (r.ok) setData(r.data);
  };
  usePolling(load, 60000);

  if (!data) return null;
  const lists = data.lists.filter((l) => l.items.length);
  if (!lists.length && !data.reviewWaiting) return null;

  // Turant list se hatao (bheja); server pe share route ne likh diya
  const drop = (kind: Kind, bookingId: string) =>
    setData((d) => (d ? { ...d, lists: d.lists.map((l) => (l.kind === kind ? { ...l, items: l.items.filter((i) => i.bookingId !== bookingId) } : l)) } : d));

  const send = async (kind: Kind, i: Item) => {
    setBusy(`${kind}:${i.bookingId}`);
    const ok = await sendWhatsApp(i.bookingId, kind);
    setBusy(null);
    if (ok) drop(kind, i.bookingId);
  };

  const skip = async (kind: Kind, i: Item) => {
    const r = await api("/hotel/api/whatsapp-todo", "POST", { bookingId: i.bookingId, kind });
    if (!r.ok) return toast.error(r.error);
    drop(kind, i.bookingId);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 mb-5">
      <h2 className="font-semibold text-gray-900 mb-1 flex items-center gap-2">
        <MessageCircle className="w-4 h-4 text-green-600" aria-hidden="true" /> WhatsApp to send
      </h2>
      <p className="text-xs text-gray-500 mb-3">Tap Send: WhatsApp opens with the message ready. Press send there.</p>
      <div className="grid md:grid-cols-3 gap-4">
        {lists.map((l) => (
          <div key={l.kind}>
            <p className="text-sm font-semibold text-gray-900">{TITLE[l.kind].title} <span className="font-normal text-gray-500">({l.items.length})</span></p>
            <p className="text-xs text-gray-500 mb-1">{TITLE[l.kind].hint}</p>
            <ul className="divide-y">
              {l.items.map((i) => (
                <li key={i.bookingId} className="flex items-center gap-2 py-2">
                  <Link href={`/dashboard/bookings/${i.bookingId}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block text-sm font-medium truncate">{i.guestName}</span>
                    <span className="block text-xs text-gray-500">
                      {i.group ? "Group" : `Room ${i.roomNumber}`}
                      {l.kind === "confirm" ? ` · arrives ${shortDate(i.checkIn)}` : ""}
                    </span>
                  </Link>
                  <button onClick={() => skip(l.kind, i)} className="shrink-0 text-xs text-gray-500 hover:text-gray-800 px-1.5 h-9">Skip</button>
                  <button
                    disabled={busy === `${l.kind}:${i.bookingId}`}
                    onClick={() => send(l.kind, i)}
                    className="shrink-0 h-9 px-3 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    Send
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {data.reviewWaiting && (
        <p className="text-xs text-gray-500 mt-3">
          So that happy guests can also rate you on Google, add your Google review link in{" "}
          <Link href="/dashboard/room-service/setup" className="text-[#1E6FD9] underline">Room service → Items &amp; guest info</Link>.
        </p>
      )}
    </div>
  );
}
