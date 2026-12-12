"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { BedDouble, ConciergeBell, Copy, Download, ExternalLink, MessageCircle, Pause, Pencil, Play, Plus, Printer, QrCode, RefreshCw, Trash2, X } from "lucide-react";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, peekApi, btnPrimary, btnSoft, input } from "@/lib/hotel/ui";
import { fileName, makeQrCard, makeRoomCard } from "@/lib/hotel/qr-card";
import { CARD_SERVICES } from "@/lib/hotel/services";
import { BUSINESS } from "@/lib/business";

// QR codes — sirf jo HO khud banaye:
//  • Booking QR (Reception 1, Gate...) — guest booking request bhejta hai
//  • "May I help you?" room QR — room ke andar; guest ruka ho toh free items, food, staff, WiFi...

interface BookingQr {
  id: string;
  label: string;
  isActive: boolean;
  url: string;
}
interface RoomRow {
  id: string;
  number: string;
  floor: string | null;
  roomType: string;
  url: string | null;
}

async function bookingCard(url: string, hotelName: string, label: string) {
  const qrImage = await QRCode.toDataURL(url, { width: 800, margin: 1 });
  try {
    return await makeQrCard({ qrImage, hotelName, small: label, big: "Book a room", instruction: "Scan to book your stay", brand: BUSINESS.brand });
  } catch {
    return qrImage;
  }
}

async function roomCard(url: string, hotelName: string, roomNumber: string) {
  const qrImage = await QRCode.toDataURL(url, { width: 800, margin: 1 });
  try {
    return await makeRoomCard({ qrImage, hotelName, roomNumber, services: CARD_SERVICES, brand: BUSINESS.brand });
  } catch {
    return qrImage;
  }
}

function downloadImage(src: string, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = src;
  a.click();
}

// Ek ya kai card ek saath print
function printCards(images: string[]) {
  const w = window.open("", "_blank");
  if (!w) return toast.error("Allow pop-ups to print");
  const imgs = images.map((src) => `<img src="${src}">`).join("");
  w.document.write(
    `<html><head><title>QR codes</title><style>@page{margin:8mm}body{margin:0;display:flex;flex-wrap:wrap;gap:6mm;justify-content:center}img{width:90mm;height:auto;page-break-inside:avoid}</style></head><body>${imgs}<script>Promise.all([...document.images].map(i=>i.complete?1:new Promise(r=>i.onload=r))).then(()=>setTimeout(()=>window.print(),200))</script></body></html>`
  );
  w.document.close();
}

export default function QrCodesPage() {
  // Pichhli baar ka data (isi tab mein) — turant dikhe, taaza peeche se aa jaata hai
  const [hotelName, setHotelName] = useState(() => peekApi<{ hotelName: string }>("/hotel/api/booking-qr")?.hotelName ?? "");
  const [qrs, setQrs] = useState<BookingQr[] | null>(() => peekApi<{ qrs: BookingQr[] }>("/hotel/api/booking-qr")?.qrs ?? null);
  const [rooms, setRooms] = useState<RoomRow[] | null>(() => peekApi<RoomRow[]>("/hotel/api/room-qr"));
  const [cards, setCards] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    const [a, b] = await Promise.all([
      api<{ hotelName: string; qrs: BookingQr[] }>("/hotel/api/booking-qr"),
      api<RoomRow[]>("/hotel/api/room-qr"),
    ]);
    if (!a.ok) return toast.error(a.error);
    if (!b.ok) return toast.error(b.error);
    setHotelName(a.data.hotelName);
    setQrs(a.data.qrs);
    setRooms(b.data);
  };
  useEffect(() => {
    load();
  }, []);

  const roomQrs = (rooms ?? []).filter((r) => r.url);
  const roomsWithout = (rooms ?? []).filter((r) => !r.url);

  // Card preview — jaisa print hoga (url badle toh naya)
  useEffect(() => {
    if (!qrs || !rooms) return;
    let stale = false;
    (async () => {
      const out: Record<string, string> = {};
      for (const q of qrs) out[`b:${q.id}`] = await bookingCard(q.url, hotelName, q.label);
      for (const r of rooms) if (r.url) out[`r:${r.id}`] = await roomCard(r.url, hotelName, r.number);
      if (!stale) setCards(out);
    })();
    return () => {
      stale = true;
    };
  }, [qrs, rooms, hotelName]);

  const call = async (url: string, method: string, body: object | undefined, ok: string) => {
    setBusy(true);
    const r = await api(url, method, body);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return false;
    }
    toast.success(ok);
    load();
    return true;
  };

  const renameQr = async (q: BookingQr) => {
    const label = await promptDialog("New name", q.label);
    if (label?.trim() && label.trim() !== q.label) call("/hotel/api/booking-qr", "PATCH", { id: q.id, label }, "Renamed");
  };
  const newBookingLink = async (q: BookingQr) => {
    if (!(await confirmDialog(`Make a new "${q.label}" QR? The old printed one will stop working.`))) return;
    call("/hotel/api/booking-qr", "PATCH", { id: q.id, regenerate: true }, "New QR ready. Print it again.");
  };
  const newRoomLink = async (r: RoomRow) => {
    if (!(await confirmDialog(`Make a new QR for room ${r.number}? The old printed one will stop working.`))) return;
    call("/hotel/api/room-qr", "PATCH", { roomId: r.id }, "New QR ready. Print it again.");
  };
  const removeRoomQr = async (r: RoomRow) => {
    if (!(await confirmDialog(`Remove the QR of room ${r.number}? The printed one will stop working.`))) return;
    call(`/hotel/api/room-qr?roomId=${r.id}`, "DELETE", undefined, "QR removed");
  };

  // Booking link guest ko seedha bhejna — jo guest hotel mein nahi hai (phone / WhatsApp pe poochh raha hai) woh QR scan nahi kar sakta
  const copyBookingLink = async (q: BookingQr) => {
    try {
      await navigator.clipboard.writeText(q.url);
      toast.success("Booking link copied");
    } catch {
      toast.error("Could not copy. Open the link and copy it from the address bar.");
    }
  };
  // WhatsApp khulta hai, message likha hua — staff contact chun ke Send dabaye
  const whatsappBookingLink = (q: BookingQr) => {
    const text = `Namaste! To book a room at *${hotelName}*, please open this link, choose your dates and room, and send your request:
${q.url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  if (!qrs || !rooms) return <PageSkeleton />;

  const cardBox = (key: string, title: string, sub: string, actions: React.ReactNode, dim = false, share?: React.ReactNode) => (
    <div key={key} className={`bg-white rounded-xl border border-gray-200 p-4 ${dim ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 truncate">{title}</p>
          <p className="text-xs text-gray-500 truncate">{sub}</p>
        </div>
      </div>
      {cards[key] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cards[key]} alt={`${title} QR card`} className="w-44 mx-auto rounded-lg border" />
      ) : (
        <div className="w-44 h-60 mx-auto rounded-lg bg-gray-100 animate-pulse" />
      )}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button disabled={!cards[key]} onClick={() => downloadImage(cards[key], fileName(hotelName, title, "QR"))} className={`${btnPrimary} inline-flex items-center justify-center gap-1.5`}>
          <Download className="w-4 h-4" aria-hidden="true" /> Download
        </button>
        <button disabled={!cards[key]} onClick={() => printCards([cards[key]])} className={`${btnSoft} inline-flex items-center justify-center gap-1.5`}>
          <Printer className="w-4 h-4" aria-hidden="true" /> Print
        </button>
      </div>
      {share}
      <div className="flex justify-center gap-1 mt-2 text-gray-600">{actions}</div>
    </div>
  );
  const iconBtn = (label: string, onClick: () => void, icon: React.ReactNode, danger = false) => (
    <button disabled={busy} onClick={onClick} title={label} aria-label={label}
      className={`w-10 h-10 rounded-lg flex items-center justify-center ${danger ? "hover:bg-red-50 text-red-600" : "hover:bg-gray-100"}`}>
      {icon}
    </button>
  );
  const tryLink = (url: string, label: string) => (
    <a href={url} target="_blank" rel="noreferrer" title="Try it" aria-label={`Try ${label}`} className="w-10 h-10 rounded-lg hover:bg-gray-100 flex items-center justify-center"><ExternalLink className="w-4 h-4" /></a>
  );

  const nothing = qrs.length === 0 && roomQrs.length === 0;

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">QR codes</h1>
          <p className="text-gray-500">Make the QR codes you need, then print and place them.</p>
        </div>
        <button onClick={() => setCreating(true)} className={`${btnPrimary} inline-flex items-center gap-2 h-12 px-5 text-base`}>
          <Plus className="w-5 h-5" aria-hidden="true" /> New QR
        </button>
      </div>

      {nothing && (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <QrCode className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-gray-600 mb-4">No QR codes yet. Make a booking QR for the reception, or a &ldquo;May I help you?&rdquo; QR for a room.</p>
          <button onClick={() => setCreating(true)} className={btnPrimary}>Make your first QR</button>
        </div>
      )}

      {qrs.length > 0 && (
        <section className="mb-8">
          <h2 className="font-semibold text-gray-900 mb-1 flex items-center gap-2"><BedDouble className="w-4 h-4 text-[#1E6FD9]" aria-hidden="true" /> Booking QR codes</h2>
          <p className="text-xs text-gray-500 mb-3">Guests scan these to send a booking request. You can also send the link on WhatsApp. Requests come to Bookings → Online requests.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {qrs.map((q) =>
              cardBox(`b:${q.id}`, q.label, q.isActive ? "Booking · On" : "Booking · Off", (
                <>
                  {tryLink(q.url, q.label)}
                  {iconBtn(`Rename ${q.label}`, () => renameQr(q), <Pencil className="w-4 h-4" />)}
                  {iconBtn(q.isActive ? `Turn off ${q.label}` : `Turn on ${q.label}`, () => call("/hotel/api/booking-qr", "PATCH", { id: q.id, isActive: !q.isActive }, q.isActive ? "QR turned off" : "QR turned on"), q.isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />)}
                  {iconBtn(`New QR for ${q.label}`, () => newBookingLink(q), <RefreshCw className="w-4 h-4" />, true)}
                </>
              ), !q.isActive, (
                // Link seedha guest ko — band QR ka link kaam nahi karta, isliye tab button bhi band
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button disabled={!q.isActive} onClick={() => copyBookingLink(q)} className={`${btnSoft} inline-flex items-center justify-center gap-1.5`}>
                    <Copy className="w-4 h-4" aria-hidden="true" /> Copy link
                  </button>
                  <button disabled={!q.isActive} onClick={() => whatsappBookingLink(q)} className={`${btnSoft} inline-flex items-center justify-center gap-1.5`}>
                    <MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {roomQrs.length > 0 && (
        <section className="mb-8">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
            <div>
              <h2 className="font-semibold text-gray-900 mb-1 flex items-center gap-2"><ConciergeBell className="w-4 h-4 text-[#1E6FD9]" aria-hidden="true" /> &ldquo;May I help you?&rdquo; room QR codes</h2>
              <p className="text-xs text-gray-500">Put inside the room. The staying guest gets free items, food, staff, WiFi, WhatsApp, bill and more.</p>
            </div>
            {roomQrs.length > 1 && (
              <button
                disabled={busy || roomQrs.some((r) => !cards[`r:${r.id}`])}
                onClick={() => printCards(roomQrs.map((r) => cards[`r:${r.id}`]))}
                className={`${btnSoft} inline-flex items-center gap-2`}
              >
                <Printer className="w-4 h-4" aria-hidden="true" /> Print all ({roomQrs.length})
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {roomQrs.map((r) =>
              cardBox(`r:${r.id}`, `Room ${r.number}`, `${r.roomType}${r.floor ? ` · Floor ${r.floor}` : ""}`, (
                <>
                  {tryLink(r.url!, `room ${r.number}`)}
                  {iconBtn(`New QR for room ${r.number}`, () => newRoomLink(r), <RefreshCw className="w-4 h-4" />)}
                  {iconBtn(`Remove QR of room ${r.number}`, () => removeRoomQr(r), <Trash2 className="w-4 h-4" />, true)}
                </>
              ))
            )}
          </div>
        </section>
      )}

      <p className="text-xs text-gray-500">To take an advance by UPI or Razorpay, set it up in <a href="/hotel/dashboard/payments" className="text-[#1558B0] underline">Payments</a>. Free items, menu and WiFi are in Room service → Items &amp; guest info.</p>

      {creating && (
        <NewQrModal
          roomsWithout={roomsWithout}
          busy={busy}
          onClose={() => setCreating(false)}
          onBooking={async (label) => (await call("/hotel/api/booking-qr", "POST", { label }, "Booking QR ready")) && setCreating(false)}
          onRoom={async (roomId) => (await call("/hotel/api/room-qr", "POST", { roomId }, "Room QR ready")) && setCreating(false)}
          onAllRooms={async () => (await call("/hotel/api/room-qr", "POST", { all: true }, "QR made for every room")) && setCreating(false)}
          nextReception={`Reception ${qrs.length + 1}`}
        />
      )}
    </div>
  );
}

// "+ New QR" — pehle kaunsa QR, phir naam / room
function NewQrModal({ roomsWithout, busy, onClose, onBooking, onRoom, onAllRooms, nextReception }: {
  roomsWithout: RoomRow[];
  busy: boolean;
  onClose: () => void;
  onBooking: (label: string) => void;
  onRoom: (roomId: string) => void;
  onAllRooms: () => void;
  nextReception: string;
}) {
  const [type, setType] = useState<"booking" | "room" | null>(null);
  const [label, setLabel] = useState(nextReception);
  const [roomId, setRoomId] = useState(roomsWithout[0]?.id ?? "");

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-gray-900">New QR</h3>
          <button onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="grid gap-2" role="radiogroup" aria-label="QR type">
          {([
            { key: "booking", Icon: BedDouble, title: "Booking QR", sub: "For the reception, gate or lobby. Guests send a booking request." },
            { key: "room", Icon: ConciergeBell, title: "“May I help you?” room QR", sub: "Inside a room. The staying guest asks for items, food, staff, WiFi and more." },
          ] as const).map((o) => (
            <button key={o.key} role="radio" aria-checked={type === o.key} onClick={() => setType(o.key)}
              className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left ${type === o.key ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200 hover:bg-gray-50"}`}>
              <span className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${type === o.key ? "bg-[#1E6FD9] text-white" : "bg-gray-100 text-gray-600"}`}><o.Icon className="w-5 h-5" aria-hidden="true" /></span>
              <span>
                <span className="block font-semibold text-gray-900">{o.title}</span>
                <span className="block text-xs text-gray-500">{o.sub}</span>
              </span>
            </button>
          ))}
        </div>

        {type === "booking" && (
          <form onSubmit={(e) => { e.preventDefault(); if (label.trim()) onBooking(label.trim()); }} className="mt-4 space-y-3">
            <label className="block text-sm font-medium text-gray-700">
              Name (where will you put it?)
              <input className={`${input} mt-1`} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} required autoFocus />
            </label>
            <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Making…" : "Make booking QR"}</button>
          </form>
        )}

        {type === "room" && (
          roomsWithout.length === 0 ? (
            <p className="mt-4 text-sm text-gray-600">Every room already has a QR. Add rooms in Rooms &amp; rates to make more.</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (roomId) onRoom(roomId); }} className="mt-4 space-y-3">
              <label className="block text-sm font-medium text-gray-700">
                Room
                <select className={`${input} mt-1`} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                  {roomsWithout.map((r) => <option key={r.id} value={r.id}>Room {r.number} · {r.roomType}</option>)}
                </select>
              </label>
              <button disabled={busy || !roomId} className={`${btnPrimary} w-full`}>{busy ? "Making…" : "Make room QR"}</button>
              {roomsWithout.length > 1 && (
                <button type="button" disabled={busy} onClick={onAllRooms} className={`${btnSoft} w-full`}>
                  Make for all {roomsWithout.length} rooms without a QR
                </button>
              )}
            </form>
          )
        )}
      </div>
    </div>
  );
}
