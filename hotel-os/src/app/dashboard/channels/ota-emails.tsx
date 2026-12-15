"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Mail, Plus, Trash2, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, btnPrimary, btnSoft, input } from "@/lib/hotel/ui";

// MakeMyTrip / Goibibo — hotel ke Gmail se booking email yahan forward; har email dikhe, staff booking daale ya chhode
interface MapRow {
  name: string;
  roomTypeId: string;
}
interface EmailRow {
  id: string;
  fromAddress: string;
  subject: string;
  status: string;
  receivedAt: string;
  note: string | null;
}
interface Data {
  configured: boolean;
  address: string | null;
  roomTypeMap: MapRow[];
  emails: EmailRow[];
  waiting: number;
}

const STATUS: Record<string, { label: string; badge: string }> = {
  NEEDS_REVIEW: { label: "Check", badge: "bg-amber-100 text-amber-800" },
  FORWARD_CONFIRM: { label: "Confirm forwarding", badge: "bg-red-100 text-red-700" },
  BOOKED: { label: "Booked", badge: "bg-green-100 text-green-800" },
  CANCELLED: { label: "Cancelled", badge: "bg-gray-100 text-gray-700" },
  DONE: { label: "Done", badge: "bg-green-100 text-green-800" },
  IGNORED: { label: "Ignored", badge: "bg-gray-100 text-gray-500" },
};
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// Kis site ka email (Gmail forward mein bhejne wala wahi rehta hai) — nayi booking ka source pehle se chuna
function sourceOf(from: string) {
  if (/booking\.com/i.test(from)) return "BOOKING_COM";
  if (/goibibo/i.test(from)) return "GOIBIBO";
  if (/makemytrip|\bmmt\b/i.test(from)) return "MAKEMYTRIP";
  if (/agoda/i.test(from)) return "AGODA";
  return null;
}

// Text mein links clickable (Gmail confirmation link ke liye zaroori)
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="text-[#1E6FD9] underline break-all">{p}</a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        )
      )}
    </>
  );
}

export function OtaEmails() {
  const [data, setData] = useState<Data | null>(null);
  const [roomTypes, setRoomTypes] = useState<{ id: string; name: string }[]>([]);
  const [map, setMap] = useState<MapRow[]>([]);
  const [open, setOpen] = useState<(EmailRow & { text: string }) | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await api<Data>("/hotel/api/ota-email");
    if (r.ok) {
      setData(r.data);
      setMap(r.data.roomTypeMap);
    }
  };
  useEffect(() => {
    load();
    api<{ roomTypes: { id: string; name: string }[] }>("/hotel/api/rooms").then((r) => r.ok && setRoomTypes(r.data.roomTypes));
  }, []);

  if (!data) return null;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  const createAddress = async (renew = false) => {
    if (renew && !(await confirmDialog("Get a new address? The old one stops working, so you must change the forwarding in Gmail too.", { confirmLabel: "New address" }))) return;
    setBusy(true);
    const r = await api("/hotel/api/ota-email", "POST", { renew });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const saveMap = async () => {
    setBusy(true);
    const r = await api("/hotel/api/ota-email", "PATCH", { roomTypeMap: map });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Room names saved");
    load();
  };

  const openEmail = async (e: EmailRow) => {
    const r = await api<EmailRow & { text: string }>(`/hotel/api/ota-email/${e.id}`);
    if (!r.ok) return toast.error(r.error);
    setOpen(r.data);
  };

  const mark = async (id: string, status: "DONE" | "IGNORED" | "NEEDS_REVIEW") => {
    const r = await api(`/hotel/api/ota-email/${id}`, "PATCH", { status });
    if (!r.ok) return toast.error(r.error);
    setOpen(null);
    load();
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 text-sm text-gray-700 space-y-4">
      <div>
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <Mail className="w-4 h-4 text-sky-700" aria-hidden="true" /> Booking emails from MakeMyTrip, Goibibo, Booking.com and Agoda
          {data.waiting > 0 && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800">{data.waiting} to check</span>}
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">Forward their booking emails here from Gmail. Every new email shows below and on your phone, so no booking is missed. Add the booking in Bookings with that site as the Source.</p>
      </div>

      {!data.configured ? (
        <p className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-amber-900">Email forwarding is being set up and is not live yet.</p>
      ) : !data.address ? (
        <button disabled={busy} onClick={() => createAddress()} className={btnPrimary}>Get my forwarding address</button>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <code className="px-3 py-2 rounded-lg bg-gray-100 text-gray-900 break-all">{data.address}</code>
            <button onClick={() => copy(data.address!)} className={`${btnSoft} inline-flex items-center gap-1.5`}><Copy className="w-4 h-4" aria-hidden="true" /> Copy</button>
            <button disabled={busy} onClick={() => createAddress(true)} className="text-xs text-gray-500 underline">Get a new address</button>
          </div>
          <details>
            <summary className="cursor-pointer font-medium text-gray-900">How to set it up in Gmail (one time)</summary>
            <ol className="list-decimal pl-5 mt-2 space-y-1.5">
              <li>Open the Gmail where the booking emails come → ⚙ <b>See all settings</b> → <b>Forwarding and POP/IMAP</b> → <b>Add a forwarding address</b> → paste the address above.</li>
              <li>Gmail sends a confirmation email here. It shows below as <b>Confirm forwarding</b>. Open it and click the link inside.</li>
              <li>Back in Gmail, <b>Filters and Blocked Addresses</b> → <b>Create a new filter</b> → From: <code>makemytrip.com OR goibibo.com OR booking.com OR agoda.com</code> (keep only the sites you use) → <b>Forward it to</b> this address.</li>
            </ol>
            <p className="text-xs text-gray-500 mt-2">Only their emails are forwarded. Your other emails stay private.</p>
          </details>

          <div>
            <p className="font-medium text-gray-900">Room names on MakeMyTrip</p>
            <p className="text-xs text-gray-500 mb-2">Write each room name exactly as MakeMyTrip shows it, and pick the matching room type here.</p>
            <div className="space-y-2">
              {map.map((row, i) => (
                <div key={i} className="flex flex-wrap gap-2 items-center">
                  <input className={`${input} !w-60`} value={row.name} onChange={(e) => setMap(map.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))} placeholder="Deluxe Double Room" aria-label="Room name on MakeMyTrip" maxLength={100} />
                  <span aria-hidden="true">→</span>
                  <select className={`${input} !w-48`} value={row.roomTypeId} onChange={(e) => setMap(map.map((r, j) => (j === i ? { ...r, roomTypeId: e.target.value } : r)))} aria-label="Our room type">
                    <option value="">Pick room type</option>
                    {roomTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <button onClick={() => setMap(map.filter((_, j) => j !== i))} aria-label="Remove row" className="w-9 h-9 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              <button onClick={() => setMap([...map, { name: "", roomTypeId: roomTypes[0]?.id ?? "" }])} className={`${btnSoft} inline-flex items-center gap-1.5`}><Plus className="w-4 h-4" aria-hidden="true" /> Add room name</button>
              <button disabled={busy} onClick={saveMap} className={btnPrimary}>Save room names</button>
            </div>
          </div>
        </>
      )}

      {data.emails.length > 0 && (
        <div>
          <p className="font-medium text-gray-900 mb-1">Received emails</p>
          <ul className="divide-y border rounded-lg">
            {data.emails.map((e) => (
              <li key={e.id}>
                <button onClick={() => openEmail(e)} className="w-full text-left px-3 py-2 hover:bg-gray-50 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="font-medium text-gray-900 truncate max-w-full">{e.subject}</span>
                  <span className="text-xs text-gray-500">{when(e.receivedAt)}</span>
                  <span className={`ml-auto text-[11px] font-semibold rounded-full px-2 py-0.5 ${(STATUS[e.status] ?? STATUS.NEEDS_REVIEW).badge}`}>{(STATUS[e.status] ?? STATUS.NEEDS_REVIEW).label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-2xl w-full max-h-[90vh] flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-gray-900 break-words">{open.subject}</h3>
                <p className="text-xs text-gray-500">{open.fromAddress} · {when(open.receivedAt)}</p>
              </div>
              <button onClick={() => setOpen(null)} aria-label="Close" className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="overflow-y-auto border rounded-lg p-3 text-sm whitespace-pre-wrap break-words bg-gray-50"><Linked text={open.text} /></div>
            <div className="flex flex-wrap gap-2">
              {open.status === "FORWARD_CONFIRM" ? (
                <button onClick={() => mark(open.id, "DONE")} className={btnPrimary}>I clicked the link</button>
              ) : (
                <>
                  <Link href={`/dashboard/bookings?new=1${sourceOf(open.fromAddress) ? `&source=${sourceOf(open.fromAddress)}` : ""}`} className={btnPrimary}>+ New booking</Link>
                  {open.status !== "DONE" && <button onClick={() => mark(open.id, "DONE")} className={btnSoft}>Booking added / handled</button>}
                  {open.status !== "IGNORED" && <button onClick={() => mark(open.id, "IGNORED")} className={btnSoft}>Not a booking</button>}
                  {(open.status === "DONE" || open.status === "IGNORED") && <button onClick={() => mark(open.id, "NEEDS_REVIEW")} className={btnSoft}>Mark to check again</button>}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
