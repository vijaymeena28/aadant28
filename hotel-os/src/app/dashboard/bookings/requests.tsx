"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Download, Image as ImageIcon, MessageCircle, QrCode, X } from "lucide-react";
import { promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { ID_TYPES, api, btnPrimary, btnSoft, inr, input, shortDate } from "@/lib/hotel/ui";
import { DateFilter, dayHeading, groupByDay, istKey, rangeQuery, type DateRange } from "../date-filter";
import { MEAL_LABEL, isMealPlan } from "@/lib/hotel/meal-plans";

// QR se aayi booking requests — dekho, room do, advance tay karo, Accept / Reject.
// Advance UPI / cash se aaya toh yahin "Received" mark karo.

type ReqStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
type AdvStatus = "NONE" | "PENDING" | "CLAIMED" | "PAID";

interface Row {
  id: string;
  status: ReqStatus;
  guestName: string;
  guestPhone: string;
  qrLabel: string | null;
  roomType: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  estimate: number;
  advanceAmount: number;
  advanceStatus: AdvStatus;
  advanceMethod: string | null;
  bookingId: string | null;
  createdAt: string;
}

interface Detail extends Row {
  guestEmail: string | null;
  guestAddress: string | null;
  idType: string;
  idNumber: string;
  // guest: 0 = main guest, 1.. = otherGuests[n-1]
  idPhotos: { id: string; guest: number }[];
  mealPlan: string;
  otherGuests: { name: string; child: boolean; idType: string; idNumber: string }[];
  notes: string | null;
  roomTypeId: string;
  chosenRoomId: string | null;
  chosenRoomNumber: string | null;
  rejectReason: string | null;
  bookingNumber: string | null;
  roomNumber: string | null;
  statusLink: string;
  roomTypes: { id: string; name: string; baseRate: number; maxAdults: number; maxChildren: number }[];
  freeRooms: { id: string; number: string; floor: string | null; roomTypeId: string }[];
}

const STATUS_BADGE: Record<ReqStatus, { label: string; cls: string }> = {
  PENDING: { label: "New request", cls: "bg-amber-100 text-amber-900" },
  ACCEPTED: { label: "Confirmed", cls: "bg-green-100 text-green-800" },
  REJECTED: { label: "Rejected", cls: "bg-red-100 text-red-700" },
  CANCELLED: { label: "Cancelled by guest", cls: "bg-gray-200 text-gray-700" },
};

function advLabel(r: { advanceStatus: AdvStatus; advanceMethod: string | null; advanceAmount: number }) {
  if (r.advanceStatus === "PENDING") return { text: `Advance ${inr(r.advanceAmount)} not paid yet`, cls: "text-amber-700" };
  if (r.advanceStatus === "CLAIMED")
    return { text: r.advanceMethod === "CASH" ? `Will pay ${inr(r.advanceAmount)} cash` : `Says paid ${inr(r.advanceAmount)} by UPI — check`, cls: "text-red-600 font-semibold" };
  if (r.advanceStatus === "PAID") return { text: `Advance ${inr(r.advanceAmount)} received`, cls: "text-green-700" };
  return null;
}

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
};

export function RequestsTab() {
  const [view, setView] = useState<"open" | "done">("open");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [range, setRange] = useState<DateRange>(null);

  const load = async () => {
    const r = await api<{ requests: Row[] }>(`/hotel/api/booking-requests?view=${view}${rangeQuery(range)}`);
    if (r.ok) setRows(r.data.requests);
  };
  usePolling(load, 15000, { key: `${view}${rangeQuery(range)}` });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          {(["open", "done"] as const).map((v) => (
            <button key={v} onClick={() => { setView(v); setRows(null); }}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${view === v ? "bg-white shadow-sm" : "text-gray-600"}`}>
              {v === "open" ? "Needs action" : "Done"}
            </button>
          ))}
        </div>
        <DateFilter value={range} onChange={(r) => { setRange(r); setRows(null); }} />
        <Link href="/dashboard/qr-codes" className="text-sm text-[#1558B0] font-medium inline-flex items-center gap-1">
          <QrCode className="w-4 h-4" aria-hidden="true" /> Booking QR
        </Link>
      </div>

      {!rows ? (
        <p className="text-sm text-gray-500 py-8 text-center">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          {view === "open" ? "No new requests. Guests can scan the booking QR at the reception to send one." : "Nothing here yet."}
        </div>
      ) : (
        groupByDay(rows, (r) => istKey(r.createdAt)).map((g) => (
        <div key={g.day} className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">{dayHeading(g.day)} · {g.rows.length} request{g.rows.length === 1 ? "" : "s"}</p>
        <div className="bg-white rounded-xl border border-gray-200 divide-y">
          {g.rows.map((r) => {
            // Website par advance de diya par room nahi ruka tha — room dena hai ya refund
            const adv =
              r.status === "ACCEPTED"
                ? advLabel(r)
                : r.status === "PENDING" && r.advanceStatus === "PAID"
                  ? { text: `Paid ${inr(r.advanceAmount)} online on the website, but no room was held. Give a room or refund.`, cls: "text-red-600 font-semibold" }
                  : null;
            return (
              <button key={r.id} onClick={() => setOpenId(r.id)} className="w-full text-left flex flex-wrap sm:flex-nowrap items-center gap-3 p-4 hover:bg-gray-50">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900 truncate">
                    {r.guestName} <span className="text-xs font-normal text-gray-500">· {r.guestPhone} · {ago(r.createdAt)}{r.qrLabel ? ` · via ${r.qrLabel}` : ""}</span>
                  </p>
                  <p className="text-sm text-gray-600">
                    {r.roomType} · {shortDate(r.checkIn)} → {shortDate(r.checkOut)} · {r.adults + r.children} guest{r.adults + r.children === 1 ? "" : "s"}
                  </p>
                  {adv && <p className={`text-xs ${adv.cls}`}>{adv.text}</p>}
                </div>
                <div className="text-right ml-auto">
                  <span className={`inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS_BADGE[r.status].cls}`}>{STATUS_BADGE[r.status].label}</span>
                  <p className="text-sm font-semibold text-gray-900 mt-1">{inr(r.estimate)}</p>
                </div>
              </button>
            );
          })}
        </div>
        </div>
        ))
      )}

      {openId && <RequestModal id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  );
}

// Ek guest ki ID photos — dekhna + is computer mein download. Booking page bhi yahi use karta hai
export function IdPhotos({ requestId, ids }: { requestId: string; ids: string[] }) {
  if (!ids.length) return null;
  return (
    <div className={ids.length > 1 ? "grid grid-cols-2 gap-2" : ""}>
      {ids.map((doc, i) => {
        const src = `/hotel/api/booking-requests/${requestId}/id-photo?doc=${doc}`;
        return (
          <div key={doc} className="rounded-xl border overflow-hidden">
            <a href={src} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Guest ID ${i + 1}`} className={`w-full object-contain bg-gray-50 ${ids.length > 1 ? "h-32" : "max-h-64"}`} />
              <span className="flex items-center gap-1.5 justify-center py-1.5 text-xs text-[#1558B0] font-medium">
                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" /> {ids.length > 1 ? `Photo ${i + 1} · open` : "Open full photo"}
              </span>
            </a>
            <a href={`${src}&download=1`} className="flex items-center gap-1.5 justify-center py-1.5 border-t text-xs text-gray-700 font-medium hover:bg-gray-50">
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download
            </a>
          </div>
        );
      })}
    </div>
  );
}

function RequestModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [roomId, setRoomId] = useState("");
  const [rate, setRate] = useState("");
  const [advance, setAdvance] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await api<Detail>(`/hotel/api/booking-requests/${id}`);
    if (!r.ok) {
      toast.error(r.error);
      return onClose();
    }
    setD(r.data);
    const pick = r.data.freeRooms.find((x) => x.id === r.data.chosenRoomId) ?? r.data.freeRooms.find((x) => x.roomTypeId === r.data.roomTypeId);
    setRoomId((cur) => cur || pick?.id || "");
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const room = d?.freeRooms.find((x) => x.id === roomId);
  const roomType = d?.roomTypes.find((t) => t.id === room?.roomTypeId);
  useEffect(() => {
    if (roomType) setRate(String(roomType.baseRate));
  }, [roomType?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (body: object) => {
    setBusy(true);
    const r = await api<{ message: string }>(`/hotel/api/booking-requests/${id}`, "PATCH", body);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return false;
    }
    toast.success(r.data.message);
    onChanged();
    await load();
    return true;
  };

  const reject = async () => {
    const reason = await promptDialog("Reason (the guest will see this)", "Sorry, no room is free on these dates.", { confirmLabel: "Reject request" });
    if (reason === null) return;
    act({ action: "reject", reason });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(d!.statusLink);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  if (!d) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <p className="bg-white rounded-xl px-6 py-4 text-gray-600">Loading…</p>
      </div>
    );
  }

  const whatsapp = `https://wa.me/91${d.guestPhone}?text=${encodeURIComponent(
    `Hello ${d.guestName}, your booking request at our hotel: ${d.statusLink}`
  )}`;
  const adv = d.status === "ACCEPTED" ? advLabel(d) : null;
  const typeRooms = d.freeRooms.filter((x) => x.roomTypeId === d.roomTypeId);
  const otherRooms = d.freeRooms.filter((x) => x.roomTypeId !== d.roomTypeId);
  const typeName = (tid: string) => d.roomTypes.find((t) => t.id === tid)?.name ?? "";
  const asked = d.roomTypes.find((t) => t.id === d.roomTypeId);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-5 py-3 flex items-center justify-between z-10">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{d.guestName}</h3>
            <span className={`inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS_BADGE[d.status].cls}`}>{STATUS_BADGE[d.status].label}</span>
          </div>
          <button onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {d.qrLabel && <><p className="text-gray-500">Sent from</p><p>{d.qrLabel} QR</p></>}
            <p className="text-gray-500">Mobile</p><p><a href={`tel:${d.guestPhone}`} className="text-[#1558B0]">{d.guestPhone}</a></p>
            <p className="text-gray-500">Dates</p><p>{shortDate(d.checkIn)} → {shortDate(d.checkOut)}</p>
            <p className="text-gray-500">Guests</p>
            <p>
              {d.adults} adult{d.adults === 1 ? "" : "s"}{d.children ? `, ${d.children} child${d.children === 1 ? "" : "ren"}` : ""}
              {/* Room ki limit se zyada — accept se pehle extra bed / bada room tay karo */}
              {asked && (d.adults > asked.maxAdults || d.children > asked.maxChildren) && (
                <span className="block text-amber-700 font-medium">More than {asked.name} fits ({asked.maxAdults} adults, {asked.maxChildren} children) — add an extra bed or give a bigger room</span>
              )}
            </p>
            <p className="text-gray-500">Asked for</p><p>{d.roomType}{d.chosenRoomNumber ? ` · room ${d.chosenRoomNumber}` : " · any room"}</p>
            {d.mealPlan && d.mealPlan !== "EP" && isMealPlan(d.mealPlan) && <><p className="text-gray-500">Meals</p><p>{MEAL_LABEL[d.mealPlan]}</p></>}
            <p className="text-gray-500">Estimate shown</p><p className="font-semibold">{inr(d.estimate)}</p>
            <p className="text-gray-500">ID</p><p>{ID_TYPES.find((t) => t.value === d.idType)?.label ?? d.idType}: {d.idNumber}</p>
            {d.guestEmail && <><p className="text-gray-500">Email</p><p className="break-all">{d.guestEmail}</p></>}
            {d.guestAddress && <><p className="text-gray-500">Address</p><p>{d.guestAddress}</p></>}
          </div>
          {d.notes && <p className="bg-amber-50 border border-amber-200 rounded-lg p-2">{d.notes}</p>}
          {/* Main guest ki ID photos */}
          <IdPhotos requestId={d.id} ids={d.idPhotos.filter((p) => p.guest === 0).map((p) => p.id)} />

          {/* Saath aaye baaki guests — naam, ID aur unki photos */}
          {d.otherGuests.length > 0 && (
            <div className="space-y-2">
              <p className="font-semibold text-gray-900">Other guests ({d.otherGuests.length})</p>
              {d.otherGuests.map((o, i) => (
                <div key={i} className="rounded-xl border p-3 space-y-2">
                  <p>
                    <span className="font-medium">{i + 2}. {o.name}</span>
                    {o.child && <span className="text-gray-500"> (child)</span>}
                    {o.idNumber && <> · {ID_TYPES.find((t) => t.value === o.idType)?.label ?? o.idType}: {o.idNumber}</>}
                  </p>
                  <IdPhotos requestId={d.id} ids={d.idPhotos.filter((p) => p.guest === i + 1).map((p) => p.id)} />
                </div>
              ))}
            </div>
          )}

          {/* Accept / Reject */}
          {d.status === "PENDING" && (
            <div className="border-t pt-4 space-y-3">
              {d.advanceStatus === "PAID" && (
                <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
                  This guest already paid <b>{inr(d.advanceAmount)}</b> online on your website, but no room was held for them. Accept to give a room (the payment is added to the booking), or reject and refund the amount from your Razorpay account.
                </p>
              )}
              {d.freeRooms.length === 0 ? (
                <p className="text-red-600">No room is free on these dates. Reject the request or change another booking first.</p>
              ) : (
                <>
                  <label className="block font-medium text-gray-700">
                    Give room
                    <select className={`${input} mt-1`} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                      {typeRooms.length > 0 && (
                        <optgroup label={typeName(d.roomTypeId)}>
                          {typeRooms.map((x) => <option key={x.id} value={x.id}>Room {x.number}{x.id === d.chosenRoomId ? " (guest chose)" : ""}</option>)}
                        </optgroup>
                      )}
                      {otherRooms.length > 0 && (
                        <optgroup label="Other room types">
                          {otherRooms.map((x) => <option key={x.id} value={x.id}>Room {x.number} · {typeName(x.roomTypeId)}</option>)}
                        </optgroup>
                      )}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block font-medium text-gray-700">
                      Rate / night (₹)
                      <input type="number" min={0} className={`${input} mt-1`} value={rate} onChange={(e) => setRate(e.target.value)} />
                    </label>
                    {d.advanceStatus !== "PAID" && (
                      <label className="block font-medium text-gray-700">
                        Advance to ask (₹)
                        <input type="number" min={0} className={`${input} mt-1`} value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0 = no advance" />
                      </label>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">The guest sees the confirmation and the advance on their phone right away.</p>
                </>
              )}
              <div className="flex gap-2">
                <button disabled={busy || !roomId} onClick={() => act({ action: "accept", roomId, ratePerNight: rate === "" ? undefined : rate, advanceAmount: Number(advance) || 0 })} className={`${btnPrimary} flex-1`}>
                  {busy ? "Saving…" : "Accept & book"}
                </button>
                <button disabled={busy} onClick={reject} className="px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-lg text-sm">Reject</button>
              </div>
            </div>
          )}

          {/* Confirm ho gaya */}
          {d.status === "ACCEPTED" && (
            <div className="border-t pt-4 space-y-3">
              <p>
                Booking <b>{d.bookingNumber}</b>{d.roomNumber ? <> · Room <b>{d.roomNumber}</b></> : null}
                {d.bookingId && <> · <Link href={`/dashboard/bookings/${d.bookingId}`} className="text-[#1558B0] underline">open booking</Link></>}
              </p>
              {adv && <p className={adv.cls}>{adv.text}</p>}
              {(d.advanceStatus === "PENDING" || d.advanceStatus === "CLAIMED") && (
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} onClick={() => act({ action: "advance-received", method: "CASH" })} className={btnSoft}>Cash received</button>
                  <button disabled={busy} onClick={() => act({ action: "advance-received", method: "UPI" })} className={btnPrimary}>UPI received</button>
                </div>
              )}
            </div>
          )}
          {d.status === "REJECTED" && d.rejectReason && <p className="text-red-600">Reason: {d.rejectReason}</p>}

          {/* Guest ka link */}
          <div className="border-t pt-4">
            <p className="text-xs text-gray-500 mb-2">Guest&apos;s status page (confirmation and advance):</p>
            <div className="flex gap-2">
              <button onClick={copyLink} className={`${btnSoft} inline-flex items-center gap-1.5`}><Copy className="w-4 h-4" aria-hidden="true" /> Copy link</button>
              <a href={whatsapp} target="_blank" rel="noreferrer" className="px-4 py-2.5 bg-green-50 hover:bg-green-100 text-green-700 font-medium rounded-lg text-sm inline-flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4" aria-hidden="true" /> Send on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
