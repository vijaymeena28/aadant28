"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { MessageCircle, ArrowLeft, BedDouble, CalendarDays, Camera, Contact, Phone, Printer, Trash2, Users, X } from "lucide-react";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { ForeignFields, type ForeignInfo } from "../foreign-fields";
import { IdPhotoPicker } from "../id-photo-picker";
import { sendWhatsApp, type ShareKind } from "@/lib/hotel/wa-share";
import {
  BOOKING_STATUS, ID_TYPES, PAY_METHODS, SOURCES, addDaysKey, api, peekApi, btnPrimary, btnSoft, inr, input, nightsKey, shortDate,
  type BookingStatus,
} from "@/lib/hotel/ui";
import { MEAL_LABEL, isMealPlan } from "@/lib/hotel/meal-plans";
import { extrasTaxLines, half, roomTax, type TaxSettings } from "@/lib/hotel/tax";

interface Bill {
  nights: number;
  perNight: number;
  roomCharges: number;
  // roomCharges mein se meal plan ka hissa
  mealCharges: number;
  discount: number;
  taxable: number;
  servicePercent: number;
  roomService: number;
  taxPercent: number;
  taxAmount: number;
  roomTotal: number;
  extraCharges: number;
  extrasService: number;
  extrasTaxPercent: number;
  extrasTax: number;
  extrasTaxIncluded: boolean;
  extrasTotal: number;
  extrasTaxAdded?: number;
  // Advanced billing — tariff ka meal plan wala hissa (alag line, apna GST)
  planCharges: number;
  planService: number;
  planTaxPercent: number;
  planTax: number;
  planTotal: number;
  total: number;
  paid: number;
  due: number;
}

interface Amenity {
  id: string;
  name: string;
  price: number;
  sacCode: string | null;
  gstPercent: number;
}

interface Booking {
  id: string;
  bookingNumber: string;
  billNumber: string | null;
  status: BookingStatus;
  source: string;
  checkIn: string;
  checkOut: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  adults: number;
  children: number;
  extraBeds: number;
  ratePerNight: number;
  extraBedRate: number;
  mealPlan: string;
  mealRate: number;
  planPerNight: number;
  planTaxPercent: number;
  // Ek raat ka tariff GST ke saath — room, plan, dono
  gross: { roomGross: number; planGross: number; gross: number };
  billTo: { name: string; gstin: string; address: string };
  groupId: string | null;
  preCheckinAt: string | null;
  arrivalTime: string | null;
  // Booking ki ID photos (pre check-in mein guest ne bheji ya front desk ne li) — guest: 0 = main, 1.. = otherGuests[n-1]
  checkinPhotos?: { id: string; guest: number }[];
  discount: number;
  notes: string | null;
  cancelReason: string | null;
  guest: { id: string; name: string; phone: string; email: string | null; address: string | null; idType: string | null; idNumber: string | null; foreignInfo: ForeignInfo | null };
  room: { id: string; number: string; floor: string | null; status: string };
  roomType: { id: string; name: string; maxAdults: number; maxChildren: number };
  charges: { id: string; description: string; amount: number; sacCode: string | null; gstPercent: number | null; createdAt: string }[];
  payments: { id: string; amount: number; method: string; note: string | null; createdAt: string }[];
  bill: Bill;
  // Owner ki GST / service charge setting — check-out popup ka andaaza
  tax: TaxSettings;
  today: string;
  canDeletePayments: boolean;
  otherGuests: { name: string; child: boolean; idType: string; idNumber: string }[];
  // guest: 0 = main guest, 1.. = otherGuests[n-1]
  qrRequest: { id: string; idPhotos: { id: string; guest: number }[] } | null;
  upi: { upiId: string; payeeName: string } | null;
}

const QUICK_CHARGES = ["Food / room service", "Laundry", "Minibar", "Extra bed", "Late check-out", "Pickup / drop"];

// Server ke computeBill jaisa — check-out popup mein turant hisaab dikhane ke liye
function estimate(b: Booking, checkOut: string, discount: number, payNow: number) {
  const nights = nightsKey(b.checkIn, checkOut);
  const perNight = b.ratePerNight + b.extraBeds * b.extraBedRate + (b.mealRate ?? 0) * (b.adults + b.children);
  const roomCharges = perNight * nights;
  const disc = Math.min(discount, roomCharges);
  const room = roomTax(roomCharges - disc, nights, b.tax);
  // Extra charges check-out popup mein nahi badalte — server ka hisaab hi
  const extras = { extrasService: b.bill.extrasService, extrasTax: b.bill.extrasTax, extrasTotal: b.bill.extrasTotal };
  const r2 = (x: number) => Math.round(x * 100) / 100;
  // Meal plan wala hissa — raatein badlein toh yeh bhi
  const planCharges = r2((b.planPerNight ?? 0) * nights);
  const planService = r2((planCharges * b.tax.servicePercent) / 100);
  const planTax = r2(((planCharges + planService) * (b.planTaxPercent ?? 0)) / 100);
  const planTotal = r2(planCharges + planService + planTax);
  const total = r2(room.roomTotal + planTotal + extras.extrasTotal);
  const due = r2(total - b.bill.paid - payNow);
  return { nights, roomCharges, disc, ...room, ...extras, planCharges, planTotal, total, due };
}

// Is booking ke discount jo manzoori ka intezaar kar rahe hain
interface PendingDiscount {
  id: string;
  kind: "DISCOUNT" | "RATE";
  amount: number;
  oldRate: number | null;
  mine: boolean;
}

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  // Pichhli baar ka data (isi tab mein) — booking turant dikhe, taaza peeche se aa jaata hai
  const [b, setB] = useState<Booking | null>(() => peekApi<Booking>(`/hotel/api/bookings/${id}`));
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<null | "checkin" | "checkout" | "charge" | "payment" | "edit" | "idphoto">(null);
  const [discounts, setDiscounts] = useState<{ canApprove: boolean; pending: PendingDiscount[] }>(
    () => peekApi(`/hotel/api/discount-requests?bookingId=${id}`) ?? { canApprove: false, pending: [] }
  );

  const load = async () => {
    const [r, d] = await Promise.all([
      api<Booking>(`/hotel/api/bookings/${id}`),
      api<{ canApprove: boolean; pending: PendingDiscount[] }>(`/hotel/api/discount-requests?bookingId=${id}`),
    ]);
    if (r.ok) setB(r.data);
    else setNotFound(true);
    if (d.ok) setDiscounts(d.data);
  };

  const decideDiscount = async (requestId: string, action: "approve" | "reject" | "withdraw") => {
    setBusy(true);
    const r = await api<{ message: string }>(`/hotel/api/discount-requests/${requestId}`, "PATCH", { action });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.data.message);
    load();
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const act = async (body: object, success?: string) => {
    setBusy(true);
    const r = await api<{ message: string; billNumber?: string }>(`/hotel/api/bookings/${id}`, "PATCH", body);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return false;
    }
    toast.success(success ?? r.data.message);
    setModal(null);
    await load();
    return r.data;
  };

  if (notFound) {
    return (
      <div className="bg-white rounded-xl border p-10 text-center">
        <p className="text-gray-500 mb-4">Booking not found.</p>
        <Link href="/dashboard/bookings" className={btnPrimary}>Back to bookings</Link>
      </div>
    );
  }
  if (!b) return <PageSkeleton />;

  const cancel = async () => {
    const reason = await promptDialog("Reason for cancelling (optional)", "", { confirmLabel: "Cancel booking" });
    if (reason === null) return;
    act({ action: "cancel", reason });
  };
  const noShow = async () => {
    if (!(await confirmDialog(`Mark ${b.guest.name} as no-show? The room becomes free.`))) return;
    act({ action: "noshow" });
  };
  const deleteCharge = async (chargeId: string) => {
    if (!(await confirmDialog("Remove this charge?"))) return;
    const r = await api(`/hotel/api/bookings/${id}/charges?chargeId=${chargeId}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };
  const deletePayment = async (paymentId: string) => {
    if (!(await confirmDialog("Remove this payment entry?"))) return;
    const r = await api(`/hotel/api/bookings/${id}/payments?paymentId=${paymentId}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const st = BOOKING_STATUS[b.status];
  const overdue = b.status === "RESERVED" && b.checkIn < b.today;
  const { bill } = b;
  const xt = extrasTaxLines(bill);
  // Kisi charge ka apna GST % (amenity) — ek hi % likhna galat hoga
  const ownRates = b.charges.some((c) => c.gstPercent != null);
  const closed = b.status === "CANCELLED" || b.status === "NO_SHOW";

  // Ek guest (0 = main) ki ID photos — booking ki (pre check-in mein guest ne bheji ya front desk ne li) + QR booking wali.
  // Pre check-in ho chuka toh QR wali nahi (guest ne dobara bheji, guests ki ginti bhi nayi)
  const own = b.checkinPhotos ?? [];
  const idPhotoLinks = (guest: number) => {
    const qr = b.qrRequest;
    const mine = [
      ...own.filter((p) => p.guest === guest).map((p) => ({ id: p.id, src: `/hotel/api/bookings/${b.id}/id-photo?doc=${p.id}`, byGuest: false, removable: true })),
      ...(b.preCheckinAt ? [] : (qr?.idPhotos ?? []))
        .filter((p) => p.guest === guest)
        .map((p) => ({ id: p.id, src: `/hotel/api/booking-requests/${qr!.id}/id-photo?doc=${p.id}`, byGuest: true, removable: false })),
    ];
    return mine.map((p, i) => {
      const src = p.src;
      const n = mine.length > 1 ? ` ${i + 1}` : "";
      return (
        <p key={p.id} className="flex flex-wrap gap-x-4 gap-y-1">
          <a href={src} target="_blank" rel="noreferrer" className="text-[#1558B0] font-medium underline">
            View ID photo{n}{guest === 0 && p.byGuest ? " (sent by guest)" : ""}
          </a>
          <a href={`${src}&download=1`} className="text-[#1558B0] font-medium underline">
            Download ID{n}
          </a>
          {p.removable && !closed && (
            <button type="button" onClick={() => removeIdPhoto(p.id)} className="text-gray-500 hover:text-red-600 underline">
              Remove
            </button>
          )}
        </p>
      );
    });
  };
  const removeIdPhoto = async (docId: string) => {
    if (!(await confirmDialog("Remove this ID photo?"))) return;
    const r = await api<{ message: string }>(`/hotel/api/bookings/${id}/id-photo?doc=${docId}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    toast.success(r.data.message);
    load();
  };

  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/bookings" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-3">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Bookings
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{b.guest.name}</h1>
          <p className="text-sm text-gray-500">
            {b.bookingNumber} · Room {b.room.number} ({b.roomType.name}) · {SOURCES.find((s) => s.value === b.source)?.label ?? b.source}
          </p>
        </div>
        <span className={`text-xs font-semibold rounded-full px-3 py-1 ${overdue ? "bg-red-100 text-red-700" : st.badge}`}>{overdue ? "Overdue arrival" : st.label}</span>
      </div>

      {/* Manzoori baaki discount */}
      {discounts.pending.map((p) => (
        <div key={p.id} className="mb-4 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-amber-900">
            <b>{p.kind === "RATE" ? `Rate ${p.oldRate != null ? `${inr(p.oldRate)} → ` : ""}${inr(p.amount)} / night` : `Discount ${inr(p.amount)}`}</b> is waiting for the owner&apos;s approval. Not on the bill yet.
          </p>
          <div className="flex gap-2">
            {discounts.canApprove && (
              <>
                <button disabled={busy} onClick={() => decideDiscount(p.id, "approve")} className={btnPrimary}>Approve</button>
                <button disabled={busy} onClick={() => decideDiscount(p.id, "reject")} className="px-4 py-2.5 bg-white border text-red-600 font-medium rounded-lg text-sm">Reject</button>
              </>
            )}
            {!discounts.canApprove && p.mine && (
              <button disabled={busy} onClick={() => decideDiscount(p.id, "withdraw")} className={btnSoft}>Withdraw</button>
            )}
          </div>
        </div>
      ))}

      {/* Actions */}
      <div className="flex flex-wrap gap-2 mb-5">
        {b.status === "RESERVED" && (
          <>
            <button disabled={busy} onClick={() => setModal("checkin")} className={btnPrimary}>Check in</button>
            <button disabled={busy} onClick={() => setModal("edit")} className={btnSoft}>Change dates / room</button>
            {b.checkIn <= b.today && <button disabled={busy} onClick={noShow} className={btnSoft}>No-show</button>}
            <button disabled={busy} onClick={cancel} className="px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-lg text-sm">Cancel booking</button>
          </>
        )}
        {b.status === "CHECKED_IN" && (
          <>
            <button disabled={busy} onClick={() => setModal("checkout")} className={btnPrimary}>Check out</button>
            <button disabled={busy} onClick={() => setModal("charge")} className={btnSoft}>+ Add charge</button>
            <button disabled={busy} onClick={() => setModal("payment")} className={btnSoft}>+ Payment</button>
            <button disabled={busy} onClick={() => setModal("edit")} className={btnSoft}>Extend / change room</button>
          </>
        )}
        {b.status === "CHECKED_OUT" && (
          <>
            <a href={`/hotel/print/bill/${b.id}`} target="_blank" rel="noreferrer" className={`${btnPrimary} inline-flex items-center gap-2`}>
              <Printer className="w-4 h-4" aria-hidden="true" /> Print bill
            </a>
            {bill.due > 0.5 && <button onClick={() => setModal("payment")} className={btnSoft}>Collect due {inr(bill.due)}</button>}
          </>
        )}
        {closed && bill.paid > 0 && <button onClick={() => setModal("payment")} className={btnSoft}>Record refund</button>}
      </div>

      <WhatsAppBar b={b} />

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        {/* Stay */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-2 text-sm">
          <h2 className="font-semibold text-gray-900 mb-1">Stay</h2>
          <p className="flex items-center gap-2"><CalendarDays className="w-4 h-4 text-gray-400" aria-hidden="true" /> {shortDate(b.checkIn)} → {shortDate(b.checkOut)} · {bill.nights} night{bill.nights === 1 ? "" : "s"}</p>
          <p className="flex items-center gap-2"><BedDouble className="w-4 h-4 text-gray-400" aria-hidden="true" /> Room {b.room.number}{b.room.floor ? `, floor ${b.room.floor}` : ""} · {inr(b.ratePerNight)}/night{b.extraBeds > 0 ? ` + ${b.extraBeds} extra bed` : ""}</p>
          <p className="flex items-center gap-2"><Users className="w-4 h-4 text-gray-400" aria-hidden="true" /> {b.adults} adult{b.adults === 1 ? "" : "s"}{b.children ? `, ${b.children} child${b.children === 1 ? "" : "ren"}` : ""}</p>
          {b.checkedInAt && <p className="text-gray-500">Checked in {new Date(b.checkedInAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>}
          {b.checkedOutAt && <p className="text-gray-500">Checked out {new Date(b.checkedOutAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>}
          {b.notes && <p className="bg-amber-50 border border-amber-200 rounded-lg p-2">{b.notes}</p>}
          {b.cancelReason && <p className="text-red-600">Reason: {b.cancelReason}</p>}
        </div>

        {/* Guest */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-2 text-sm">
          <h2 className="font-semibold text-gray-900 mb-1">Guest</h2>
          {b.preCheckinAt ? (
            <p className="text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 font-medium">
              ✓ Checked in online{b.arrivalTime ? ` · arriving ~${b.arrivalTime}` : ""} — ID and guests below. Just hand over the key.
            </p>
          ) : (
            b.status === "RESERVED" && <p className="text-xs text-gray-500">Online check-in not done yet — the link goes with the confirmation and reminder on WhatsApp.</p>
          )}
          <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-gray-400" aria-hidden="true" /> <a href={`tel:${b.guest.phone}`} className="text-[#1558B0]">{b.guest.phone}</a></p>
          <p className="flex items-center gap-2">
            <Contact className="w-4 h-4 text-gray-400" aria-hidden="true" />
            {b.guest.idNumber ? `${ID_TYPES.find((t) => t.value === b.guest.idType)?.label ?? b.guest.idType}: ${b.guest.idNumber}` : <span className="text-amber-700">ID proof not added</span>}
          </p>
          {/* ID photos — guest ne bheji ya front desk ne li, ek ya kai */}
          {idPhotoLinks(0)}
          {!closed && (
            <button type="button" onClick={() => setModal("idphoto")} className="inline-flex items-center gap-1.5 text-[#1558B0] font-medium hover:underline">
              <Camera className="w-4 h-4" aria-hidden="true" /> Add ID photo
            </button>
          )}
          {b.guest.foreignInfo && (
            <p className="text-gray-700">
              {b.guest.foreignInfo.nationality} · Passport {b.guest.foreignInfo.passportNo} ·{" "}
              <a href={`/hotel/print/form-c/${b.id}`} target="_blank" rel="noreferrer" className="text-[#1558B0] underline">Form C</a>
            </p>
          )}
          {b.guest.email && <p className="text-gray-600">{b.guest.email}</p>}
          {b.guest.address && <p className="text-gray-600">{b.guest.address}</p>}
          {/* Saath ruke baaki guests (QR request se) */}
          {b.otherGuests.length > 0 && (
            <div className="border-t pt-3 mt-3 space-y-2">
              <p className="font-semibold text-gray-900">Other guests ({b.otherGuests.length})</p>
              {b.otherGuests.map((o, i) => (
                <div key={i}>
                  <p>
                    <span className="font-medium">{i + 2}. {o.name}</span>
                    {o.child && <span className="text-gray-500"> (child)</span>}
                    {o.idNumber && <> · {ID_TYPES.find((t) => t.value === o.idType)?.label ?? o.idType}: {o.idNumber}</>}
                  </p>
                  {idPhotoLinks(i + 1)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bill */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 text-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900">{b.billNumber ? `Bill ${b.billNumber}` : "Bill (so far)"}</h2>
          {!b.billNumber && !closed && <span className="text-xs text-gray-500">Final at check-out</span>}
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Room</p>
        <Line label={`Room: ${inr((bill.roomCharges - (bill.mealCharges ?? 0)) / bill.nights)} × ${bill.nights} night${bill.nights === 1 ? "" : "s"}`} value={bill.roomCharges - (bill.mealCharges ?? 0)} />
        {(bill.mealCharges ?? 0) > 0 && isMealPlan(b.mealPlan) && (
          <Line label={`${MEAL_LABEL[b.mealPlan]}: ${inr(b.mealRate)} × ${b.adults + b.children} guest${b.adults + b.children === 1 ? "" : "s"} × ${bill.nights} night${bill.nights === 1 ? "" : "s"}`} value={bill.mealCharges} />
        )}
        {bill.discount > 0 && <Line label="Discount" value={-bill.discount} />}
        {bill.roomService > 0 && <Line label={`Service charge ${bill.servicePercent}%`} value={bill.roomService} />}
        {bill.taxAmount > 0 && (
          <>
            <Line label={`CGST ${bill.taxPercent / 2}%`} value={half(bill.taxAmount)} muted />
            <Line label={`SGST ${bill.taxPercent / 2}%`} value={bill.taxAmount - half(bill.taxAmount)} muted />
          </>
        )}
        <div className="flex justify-between py-1 font-semibold border-t mt-1">
          <span>Room total</span>
          <span>{inr(bill.roomTotal)}</span>
        </div>

        {/* Advanced billing — tariff ka meal plan wala hissa alag */}
        {(bill.planCharges ?? 0) > 0 && (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mt-4">Meal plan</p>
            <Line label={`Plan${isMealPlan(b.mealPlan) && b.mealPlan !== "EP" ? ` (${b.mealPlan})` : ""}: ${inr(b.planPerNight)} × ${bill.nights} night${bill.nights === 1 ? "" : "s"}`} value={bill.planCharges} />
            {bill.planService > 0 && <Line label={`Service charge ${bill.servicePercent}%`} value={bill.planService} />}
            {bill.planTax > 0 && (
              <>
                <Line label={`CGST ${bill.planTaxPercent / 2}%`} value={half(bill.planTax)} muted />
                <Line label={`SGST ${bill.planTaxPercent / 2}%`} value={bill.planTax - half(bill.planTax)} muted />
              </>
            )}
            <div className="flex justify-between py-1 font-semibold border-t mt-1">
              <span>Meal plan total</span>
              <span>{inr(bill.planTotal)}</span>
            </div>
            <p className="text-xs text-gray-500">Gross tariff {inr(b.gross.gross)} a night with GST = room {inr(b.gross.roomGross)} + meal plan {inr(b.gross.planGross)}</p>
          </>
        )}
        {b.tax.advanced && (b.billTo.name || b.billTo.gstin) && (
          <p className="text-xs text-gray-600 mt-2">B2B bill to: <b>{b.billTo.name || "—"}</b>{b.billTo.gstin ? ` · GSTIN ${b.billTo.gstin}` : ""}</p>
        )}

        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mt-4">Room service &amp; extras</p>
        {b.charges.length === 0 && <p className="text-gray-400 py-1">None</p>}
        {b.charges.map((c) => (
          <div key={c.id} className="flex items-center justify-between py-1">
            <span className="text-gray-700">
              {c.description}
              {b.tax.advanced && (c.sacCode || c.gstPercent != null) && (
                <span className="text-xs text-gray-400"> · {[c.sacCode ? `SAC ${c.sacCode}` : "", c.gstPercent != null ? `GST ${c.gstPercent}%` : ""].filter(Boolean).join(" · ")}</span>
              )}
            </span>
            <span className="flex items-center gap-1">
              {inr(c.amount)}
              {b.status === "CHECKED_IN" && (
                <button onClick={() => deleteCharge(c.id)} className="w-8 h-8 rounded-lg hover:bg-red-50 text-red-500 flex items-center justify-center" aria-label={`Remove ${c.description}`}>
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          </div>
        ))}
        {bill.extrasService > 0 && <Line label={`Service charge ${bill.servicePercent}%`} value={bill.extrasService} />}
        {xt.added > 0 && <Line label={ownRates ? "GST (as per item)" : `GST ${bill.extrasTaxPercent}%`} value={xt.added} muted />}
        {xt.inside > 0 && <p className="text-xs text-gray-500 py-1">Amounts include GST {ownRates ? "as per item" : `${bill.extrasTaxPercent}%`} ({inr(xt.inside)})</p>}
        {b.charges.length > 0 && (
          <div className="flex justify-between py-1 font-semibold border-t mt-1">
            <span>Services total</span>
            <span>{inr(bill.extrasTotal)}</span>
          </div>
        )}
        <div className="border-t-2 mt-3 pt-2 flex justify-between font-bold text-base">
          <span>Total</span>
          <span>{inr(bill.total)}</span>
        </div>

        {b.payments.length > 0 && (
          <div className="mt-3 border-t pt-2">
            <p className="text-xs font-semibold text-gray-500 mb-1">Payments</p>
            {b.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-1">
                <span className="text-gray-700">
                  {p.note || (p.amount < 0 ? "Refund" : "Payment")} · {p.method}
                  <span className="text-xs text-gray-400"> · {new Date(p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className={p.amount < 0 ? "text-red-600" : "text-green-700"}>{inr(p.amount)}</span>
                  {b.canDeletePayments && b.status !== "CHECKED_OUT" && (
                    <button onClick={() => deletePayment(p.id)} className="w-8 h-8 rounded-lg hover:bg-red-50 text-red-500 flex items-center justify-center" aria-label="Remove payment">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
        {!closed && (
          <div className={`mt-2 flex justify-between font-semibold ${bill.due > 0.5 ? "text-red-600" : "text-green-700"}`}>
            <span>{bill.due > 0.5 ? "Balance due" : bill.due < -0.5 ? "Extra paid (refund)" : "Fully paid"}</span>
            <span>{inr(Math.abs(bill.due))}</span>
          </div>
        )}
      </div>

      {modal === "idphoto" && <IdPhotoModal bookingId={b.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {modal === "checkin" && <CheckInModal b={b} busy={busy} onClose={() => setModal(null)} onSubmit={(guest) => act({ action: "checkin", guest })} />}
      {modal === "checkout" && (
        <CheckOutModal
          b={b}
          busy={busy}
          onClose={() => setModal(null)}
          onSubmit={async (body) => {
            const r = await act({ action: "checkout", ...body });
            if (r) {
              window.open(`/hotel/print/bill/${b.id}`, "_blank");
              toast("Send the bill to the guest?", { action: { label: "WhatsApp", onClick: () => sendWhatsApp(b.id, "bill") }, duration: 15000 });
            }
          }}
        />
      )}
      {modal === "charge" && <ChargeModal bookingId={b.id} advanced={b.tax.advanced} onClose={() => setModal(null)} onDone={() => { setModal(null); load(); }} />}
      {modal === "payment" && <PaymentModal b={b} refund={closed} onClose={() => setModal(null)} onDone={() => { setModal(null); load(); }} />}
      {modal === "edit" && <EditModal b={b} busy={busy} onClose={() => setModal(null)} onSubmit={(body) => act({ action: "update", ...body })} />}
    </div>
  );
}

function WhatsAppBar({ b }: { b: Booking }) {
  const items: { kind: ShareKind; label: string; show: boolean }[] = [
    { kind: "confirm", label: "Booking confirmation", show: b.status === "RESERVED" || b.status === "CHECKED_IN" },
    { kind: "reminder", label: "Arrival reminder", show: b.status === "RESERVED" },
    { kind: "welcome", label: "Welcome + room link", show: b.status === "CHECKED_IN" },
    { kind: "bill", label: "Bill link", show: b.status === "CHECKED_OUT" },
    { kind: "review", label: "Ask for review", show: b.status === "CHECKED_OUT" || b.status === "CHECKED_IN" },
  ];
  const list = items.filter((i) => i.show);
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 mb-5">
      <span className="text-sm text-gray-500 inline-flex items-center gap-1"><MessageCircle className="w-4 h-4 text-green-600" aria-hidden="true" /> WhatsApp:</span>
      {list.map((i) => (
        <button key={i.kind} onClick={() => sendWhatsApp(b.id, i.kind)} className="px-3 py-1.5 rounded-full border border-green-200 bg-green-50 text-green-800 text-sm font-medium hover:bg-green-100">
          {i.label}
        </button>
      ))}
    </div>
  );
}

// Guest ko dikhao — wo scan karke UPI se pay kare
function UpiQr({ upi, amount, note }: { upi: { upiId: string; payeeName: string }; amount: number; note: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const link = `upi://pay?pa=${upi.upiId}&pn=${encodeURIComponent(upi.payeeName || "Hotel")}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
    import("qrcode").then((Q) => Q.toDataURL(link, { width: 280, margin: 1 })).then(setSrc).catch(() => setSrc(null));
  }, [upi.upiId, upi.payeeName, amount, note]);
  if (!src) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl border p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="UPI QR code" className="w-28 h-28" />
      <p className="text-sm text-gray-700">Guest scans to pay <b>{inr(amount)}</b><br /><span className="text-xs text-gray-500">{upi.upiId}</span></p>
    </div>
  );
}

function Line({ label, value, muted }: { label: string; value: number; muted?: boolean }) {
  return (
    <div className={`flex justify-between py-1 ${muted ? "text-gray-500" : "text-gray-700"}`}>
      <span>{label}</span>
      <span>{inr(value)}</span>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Guest ki ID photo jodo — aage ki booking ka guest aaya, ya booking ke waqt photo reh gayi
function IdPhotoModal({ bookingId, onClose, onSaved }: { bookingId: string; onClose: () => void; onSaved: () => void }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!photos.length) return toast.error("Please add a photo");
    setSaving(true);
    const r = await api<{ message: string }>(`/hotel/api/bookings/${bookingId}/id-photo`, "POST", { idPhotos: photos.map((data) => ({ data, guest: 0 })) });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.data.message);
    onSaved();
  };
  return (
    <Modal title="Add ID photo" onClose={onClose}>
      <p className="text-sm text-gray-500 mb-2">Take a photo of the guest&apos;s ID, front and back.</p>
      <IdPhotoPicker photos={photos} onChange={setPhotos} disabled={saving} />
      <div className="flex gap-2 pt-4">
        <button type="button" onClick={save} disabled={saving || !photos.length} className={`${btnPrimary} flex-1`}>{saving ? "Saving..." : "Save"}</button>
        <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
      </div>
    </Modal>
  );
}

// Check-in — ID proof pakka karo
function CheckInModal({ b, busy, onClose, onSubmit }: { b: Booking; busy: boolean; onClose: () => void; onSubmit: (g: { idType: string; idNumber: string; address: string; foreignInfo: ForeignInfo | null }) => void }) {
  const [g, setG] = useState({ idType: b.guest.idType || "AADHAAR", idNumber: b.guest.idNumber || "", address: b.guest.address || "" });
  const [foreign, setForeign] = useState<ForeignInfo | null>(b.guest.foreignInfo ?? null);
  return (
    <Modal title={`Check in to room ${b.room.number}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit({ ...g, foreignInfo: foreign }); }} className="space-y-3">
        {b.checkIn < b.today && (
          <p className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-2 text-amber-800">
            Booking was for {shortDate(b.checkIn)}. Nights will be counted from today.
          </p>
        )}
        <label className="block text-sm font-medium text-gray-700">
          ID proof *
          <select className={`${input} mt-1`} value={g.idType} onChange={(e) => setG({ ...g, idType: e.target.value })}>
            {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">
          ID number *
          <input className={`${input} mt-1`} value={g.idNumber} onChange={(e) => setG({ ...g, idNumber: e.target.value })} required maxLength={40} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Address / city
          <input className={`${input} mt-1`} value={g.address} onChange={(e) => setG({ ...g, address: e.target.value })} maxLength={300} />
        </label>
        <ForeignFields value={foreign} onChange={setForeign} />
        <div className="flex gap-2 pt-1">
          <button disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "Checking in..." : "Check in"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// Check-out — final bill, baaki paisa, phir room safai ko
function CheckOutModal({ b, busy, onClose, onSubmit }: {
  b: Booking;
  busy: boolean;
  onClose: () => void;
  onSubmit: (body: { checkOut: string; discount: number; payment?: { amount: number; method: string }; allowDue: boolean }) => void;
}) {
  // Aaj se pehle ka planned check-out ho toh bhi aaj tak ka (guest ruka raha)
  const [checkOut, setCheckOut] = useState(b.today);
  const [discount, setDiscount] = useState(String(b.discount || ""));
  const first = estimate(b, b.today, b.discount, 0);
  const [amount, setAmount] = useState(String(Math.max(0, first.due)));
  const [method, setMethod] = useState("CASH");
  const [allowDue, setAllowDue] = useState(false);
  const e = estimate(b, checkOut, Number(discount) || 0, Number(amount) || 0);
  const early = checkOut < b.checkOut;

  return (
    <Modal title={`Check out · Room ${b.room.number}`} onClose={onClose}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          onSubmit({ checkOut, discount: Number(discount) || 0, payment: Number(amount) > 0 ? { amount: Number(amount), method } : undefined, allowDue });
        }}
        className="space-y-3 text-sm"
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">
            Check-out date
            <input type="date" className={`${input} mt-1`} value={checkOut} min={b.checkIn} max={b.today} onChange={(ev) => setCheckOut(ev.target.value)} required />
          </label>
          <label className="font-medium text-gray-700">
            Discount (₹)
            <input type="number" min={0} className={`${input} mt-1`} value={discount} onChange={(ev) => setDiscount(ev.target.value)} placeholder="0" />
          </label>
        </div>
        {early && <p className="text-xs text-gray-500">Leaving early: billed for {e.nights} night{e.nights === 1 ? "" : "s"} instead of {nightsKey(b.checkIn, b.checkOut)}.</p>}

        <div className="rounded-xl bg-gray-50 border p-3 space-y-1">
          <div className="flex justify-between"><span>Room × {e.nights} night{e.nights === 1 ? "" : "s"}</span><span>{inr(e.roomCharges)}</span></div>
          {e.disc > 0 && <div className="flex justify-between"><span>Discount</span><span>{inr(-e.disc)}</span></div>}
          {e.roomService > 0 && <div className="flex justify-between"><span>Service charge {e.servicePercent}%</span><span>{inr(e.roomService)}</span></div>}
          {e.taxAmount > 0 && <div className="flex justify-between text-gray-500"><span>GST {e.taxPercent}%</span><span>{inr(e.taxAmount)}</span></div>}
          {e.planCharges > 0 && <div className="flex justify-between"><span>Meal plan × {e.nights} night{e.nights === 1 ? "" : "s"} (with GST)</span><span>{inr(e.planTotal)}</span></div>}
          {b.bill.extraCharges > 0 && <div className="flex justify-between"><span>Extra charges{e.extrasService + e.extrasTax > 0 ? " (with service charge / GST)" : ""}</span><span>{inr(e.extrasTotal)}</span></div>}
          <div className="flex justify-between font-bold border-t pt-1"><span>Total</span><span>{inr(e.total)}</span></div>
          {b.bill.paid !== 0 && <div className="flex justify-between text-green-700"><span>Already paid</span><span>{inr(b.bill.paid)}</span></div>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">
            Collect now (₹)
            <input type="number" min={0} className={`${input} mt-1`} value={amount} onChange={(ev) => setAmount(ev.target.value)} />
          </label>
          <label className="font-medium text-gray-700">
            Paid by
            <select className={`${input} mt-1`} value={method} onChange={(ev) => setMethod(ev.target.value)}>
              {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
        {b.upi && method === "UPI" && Number(amount) > 0 && <UpiQr upi={b.upi} amount={Number(amount)} note={`Room ${b.room.number}`} />}
        {e.due > 0.5 ? (
          <label className="flex items-start gap-2 text-red-700">
            <input type="checkbox" checked={allowDue} onChange={(ev) => setAllowDue(ev.target.checked)} className="mt-0.5" />
            <span>{inr(e.due)} will stay due. Allow check-out with pending amount (company / credit).</span>
          </label>
        ) : e.due < -0.5 ? (
          <p className="text-amber-700">Guest paid {inr(-e.due)} extra. Give it back and record a refund after check-out.</p>
        ) : (
          <p className="text-green-700 font-medium">Fully paid</p>
        )}

        <div className="flex gap-2 pt-1">
          <button disabled={busy || (e.due > 0.5 && !allowDue)} className={`${btnPrimary} flex-1`}>{busy ? "Checking out..." : "Check out & print bill"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function ChargeModal({ bookingId, advanced, onClose, onDone }: { bookingId: string; advanced: boolean; onClose: () => void; onDone: () => void }) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  // Advanced billing — hotel ki amenities (rate, SAC, GST list se) ya apna SAC + GST %
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [picked, setPicked] = useState<Amenity | null>(null);
  const [qty, setQty] = useState("1");
  const [sacCode, setSacCode] = useState("");
  const [gstPercent, setGstPercent] = useState("");
  useEffect(() => {
    if (advanced) api<Amenity[]>("/hotel/api/amenities").then((r) => r.ok && setAmenities(r.data));
  }, [advanced]);
  const pick = (a: Amenity) => {
    setPicked(a);
    setQty("1");
    setDescription(a.name);
    setAmount(String(a.price));
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api(`/hotel/api/bookings/${bookingId}/charges`, "POST", picked
      ? { amenityId: picked.id, qty, amount }
      : { description, amount, ...(advanced ? { sacCode, gstPercent: gstPercent === "" ? undefined : gstPercent } : {}) });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Charge added");
    onDone();
  };
  return (
    <Modal title="Add charge to room bill" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {amenities.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Amenities</p>
            <div className="flex flex-wrap gap-2">
              {amenities.map((a) => (
                <button type="button" key={a.id} onClick={() => pick(a)} className={`px-3 py-1.5 rounded-full border text-xs ${picked?.id === a.id ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "hover:bg-gray-50"}`}>
                  {a.name} · {inr(a.price)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {QUICK_CHARGES.map((q) => (
            <button type="button" key={q} onClick={() => { setPicked(null); setDescription(q); }} className={`px-3 py-1.5 rounded-full border text-xs ${!picked && description === q ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "hover:bg-gray-50"}`}>
              {q}
            </button>
          ))}
        </div>
        {picked ? (
          <>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="font-medium text-gray-700">
                How many
                <input className={`${input} mt-1`} type="number" min={1} max={100} value={qty} onChange={(e) => { setQty(e.target.value); setAmount(String(Math.round(picked.price * (Number(e.target.value) || 1) * 100) / 100)); }} required />
              </label>
              <label className="font-medium text-gray-700">
                Amount (₹)
                <input className={`${input} mt-1`} type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              </label>
            </div>
            <p className="text-xs text-gray-500">{picked.name}{picked.sacCode ? ` · SAC ${picked.sacCode}` : ""} · GST {picked.gstPercent}%. GST is worked out on the bill from this rate.</p>
          </>
        ) : (
          <>
            <input className={input} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What for?" required maxLength={80} aria-label="Description" />
            <input className={input} type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={advanced ? "Amount (₹)" : "Amount (₹, final)"} required aria-label="Amount" />
            {advanced ? (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <label className="font-medium text-gray-700">
                  SAC code
                  <input className={`${input} mt-1`} value={sacCode} onChange={(e) => setSacCode(e.target.value.replace(/\D/g, ""))} maxLength={8} placeholder="Optional" />
                </label>
                <label className="font-medium text-gray-700">
                  GST %
                  <input className={`${input} mt-1`} type="number" min={0} max={28} step="0.01" value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} placeholder="As in Settings" />
                </label>
              </div>
            ) : (
              <p className="text-xs text-gray-500">Enter the final amount including any tax. It is added to the bill as is.</p>
            )}
          </>
        )}
        <div className="flex gap-2">
          <button disabled={busy} className={`${btnPrimary} flex-1`}>Add</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentModal({ b, refund, onClose, onDone }: { b: Booking; refund: boolean; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(refund ? String(b.bill.paid) : b.bill.due > 0 ? String(b.bill.due) : "");
  const [method, setMethod] = useState("CASH");
  const [note, setNote] = useState("");
  const [isRefund, setIsRefund] = useState(refund);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api(`/hotel/api/bookings/${b.id}/payments`, "POST", { amount, method, note, refund: isRefund });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(isRefund ? "Refund recorded" : "Payment added");
    onDone();
  };
  return (
    <Modal title={isRefund ? "Record refund" : "Add payment"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input className={input} type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (₹)" required aria-label="Amount" />
        <select className={input} value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method">
          {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={100} aria-label="Note" />
        {!refund && (
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={isRefund} onChange={(e) => setIsRefund(e.target.checked)} /> This is a refund to the guest
          </label>
        )}
        <div className="flex gap-2">
          <button disabled={busy} className={`${btnPrimary} flex-1`}>Save</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// Dates badlo / extend / room badlo / log / rate
function EditModal({ b, busy, onClose, onSubmit }: { b: Booking; busy: boolean; onClose: () => void; onSubmit: (body: object) => void }) {
  const inHouse = b.status === "CHECKED_IN";
  const [f, setF] = useState({
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    roomId: b.room.id,
    adults: String(b.adults),
    children: String(b.children),
    extraBeds: String(b.extraBeds),
    ratePerNight: String(b.ratePerNight),
    discount: String(b.discount || ""),
    notes: b.notes ?? "",
    name: b.guest.name,
    idType: b.guest.idType || "AADHAAR",
    idNumber: b.guest.idNumber || "",
    // Advanced billing — gross tariff (GST ke saath), room wala hissa, B2B
    gross: b.planPerNight > 0 ? String(b.gross.gross) : "",
    roomPart: b.planPerNight > 0 ? String(b.gross.roomGross) : "",
    billToName: b.billTo.name,
    billToGstin: b.billTo.gstin,
    billToAddress: b.billTo.address,
  });
  const advanced = b.tax.advanced;
  const cap = b.tax.roomTariffCap;
  const [foreign, setForeign] = useState<ForeignInfo | null>(b.guest.foreignInfo ?? null);
  const [rooms, setRooms] = useState<{ id: string; number: string; status: string; free: boolean }[] | null>(null);

  useEffect(() => {
    if (f.checkOut <= f.checkIn) return;
    let stale = false;
    api<{ id: string; number: string; status: string; free: boolean }[]>(
      `/hotel/api/availability?checkIn=${f.checkIn}&checkOut=${f.checkOut}&exclude=${b.id}`
    ).then((r) => !stale && r.ok && setRooms(r.data));
    return () => {
      stale = true;
    };
  }, [f.checkIn, f.checkOut, b.id]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...(inHouse ? {} : { checkIn: f.checkIn }),
      checkOut: f.checkOut,
      roomId: f.roomId,
      adults: f.adults,
      children: f.children,
      extraBeds: f.extraBeds,
      // Rate sirf tab bhejo jab staff ne badla (warna calendar wali booking calendar pe hi rahe)
      ratePerNight: (advanced && Number(f.gross) > 0) || f.ratePerNight === "" || Number(f.ratePerNight) === b.ratePerNight ? undefined : f.ratePerNight,
      ...(advanced
        ? {
            ...(Number(f.gross) > 0 ? { grossTariff: f.gross, roomPart: f.roomPart === "" ? undefined : f.roomPart } : {}),
            billToName: f.billToName,
            billToGstin: f.billToGstin,
            billToAddress: f.billToAddress,
          }
        : {}),
      discount: f.discount || 0,
      notes: f.notes,
      guest: { name: f.name, idType: f.idNumber ? f.idType : "", idNumber: f.idNumber, foreignInfo: foreign },
    });
  };

  return (
    <Modal title={inHouse ? "Extend stay / change room" : "Change booking"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">
            Check-in
            <input type="date" className={`${input} mt-1`} value={f.checkIn} min={b.today} disabled={inHouse}
              onChange={(e) => setF({ ...f, checkIn: e.target.value, checkOut: f.checkOut <= e.target.value ? addDaysKey(e.target.value, 1) : f.checkOut })} />
          </label>
          <label className="font-medium text-gray-700">
            Check-out
            <input type="date" className={`${input} mt-1`} value={f.checkOut} min={addDaysKey(f.checkIn, 1)} onChange={(e) => setF({ ...f, checkOut: e.target.value })} />
          </label>
        </div>
        <label className="block font-medium text-gray-700">
          Room
          <select className={`${input} mt-1`} value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
            {(rooms ?? [{ id: b.room.id, number: b.room.number, status: b.room.status, free: true }]).map((r) => {
              const ok = r.id === b.room.id || (r.free && (!inHouse || r.status === "AVAILABLE"));
              return (
                <option key={r.id} value={r.id} disabled={!ok}>
                  {r.number}{r.id === b.room.id ? " (current)" : ok ? "" : " — not free"}
                </option>
              );
            })}
          </select>
        </label>
        {rooms && !rooms.find((r) => r.id === b.room.id)?.free && f.roomId === b.room.id && (
          <p className="text-xs text-red-600">Room {b.room.number} is booked by someone else on these dates. Choose another room or other dates.</p>
        )}
        <div className="grid grid-cols-3 gap-3">
          <label className="font-medium text-gray-700">Adults<input type="number" min={1} max={20} className={`${input} mt-1`} value={f.adults} onChange={(e) => setF({ ...f, adults: e.target.value })} /></label>
          <label className="font-medium text-gray-700">Children<input type="number" min={0} max={20} className={`${input} mt-1`} value={f.children} onChange={(e) => setF({ ...f, children: e.target.value })} /></label>
          <label className="font-medium text-gray-700">Extra beds<input type="number" min={0} max={5} className={`${input} mt-1`} value={f.extraBeds} onChange={(e) => setF({ ...f, extraBeds: e.target.value })} /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">Rate / night (₹)<input type="number" min={0} className={`${input} mt-1`} value={f.ratePerNight} disabled={advanced && Number(f.gross) > 0} onChange={(e) => setF({ ...f, ratePerNight: e.target.value })} /></label>
          <label className="font-medium text-gray-700">Discount (₹)<input type="number" min={0} className={`${input} mt-1`} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} placeholder="0" /></label>
        </div>
        {advanced && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <label className="font-medium text-gray-700">Gross tariff / night (₹, with GST)<input type="number" min={0} step="0.01" className={`${input} mt-1`} value={f.gross} onChange={(e) => setF({ ...f, gross: e.target.value })} placeholder="Optional" /></label>
              <label className="font-medium text-gray-700">Room part (₹, with GST)<input type="number" min={0} step="0.01" max={cap ?? undefined} className={`${input} mt-1`} value={f.roomPart} disabled={!(Number(f.gross) > 0)} onChange={(e) => setF({ ...f, roomPart: e.target.value })} placeholder={cap ? `up to ${cap}` : ""} /></label>
            </div>
            <p className="text-xs text-gray-500">The room part{cap ? ` stays within ${inr(cap)} and` : ""} is billed as room tariff; the rest is billed as meal plan on its own line.</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="font-medium text-gray-700">Company / trade name<input className={`${input} mt-1`} value={f.billToName} onChange={(e) => setF({ ...f, billToName: e.target.value })} maxLength={120} placeholder="For a B2B bill" /></label>
              <label className="font-medium text-gray-700">Company GSTIN<input className={`${input} mt-1 uppercase`} value={f.billToGstin} onChange={(e) => setF({ ...f, billToGstin: e.target.value.toUpperCase() })} maxLength={15} /></label>
            </div>
            <label className="block font-medium text-gray-700">Company address<input className={`${input} mt-1`} value={f.billToAddress} onChange={(e) => setF({ ...f, billToAddress: e.target.value })} maxLength={300} /></label>
          </div>
        )}
        <label className="block font-medium text-gray-700">Guest name<input className={`${input} mt-1`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={80} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">
            ID proof
            <select className={`${input} mt-1`} value={f.idType} onChange={(e) => setF({ ...f, idType: e.target.value })}>
              {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="font-medium text-gray-700">ID number<input className={`${input} mt-1`} value={f.idNumber} onChange={(e) => setF({ ...f, idNumber: e.target.value })} maxLength={40} /></label>
        </div>
        <ForeignFields value={foreign} onChange={setForeign} />
        <label className="block font-medium text-gray-700">Notes<textarea rows={2} className={`${input} mt-1 resize-none`} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} /></label>
        <div className="flex gap-2 pt-1">
          <button disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "Saving..." : "Save changes"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
