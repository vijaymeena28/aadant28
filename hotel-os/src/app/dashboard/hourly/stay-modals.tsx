"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { ID_TYPES, PAY_METHODS, btnPrimary, btnSoft, inr, input } from "@/lib/hotel/ui";
import { HOURLY_SLABS, checkoutCharge, durLabel, hoursLabel, istTime, slabFor } from "@/lib/hotel/hourly-calc";
import { roomTax } from "@/lib/hotel/tax";
import type { HourlyData, HourlyStay } from "./types";

type Act = (body: Record<string, unknown>) => Promise<boolean>;

function Modal({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-4 gap-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{title}</h3>
            {sub && <p className="text-sm text-gray-500">{sub}</p>}
          </div>
          <button onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const Row = ({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) => (
  <div className={`flex justify-between gap-3 py-0.5 ${strong ? "font-bold" : ""} ${muted ? "text-gray-500" : "text-gray-700"}`}>
    <span>{label}</span>
    <span className="text-right">{value}</span>
  </div>
);

// Reservation wala guest aaya — ID pakki karo, check-in
export function CheckinModal({ s, busy, onClose, act }: { s: HourlyStay; busy: boolean; onClose: () => void; act: Act }) {
  const [g, setG] = useState({ idType: s.idType || "AADHAAR", idNumber: s.idNumber || "", address: s.address || "" });
  return (
    <Modal title={`Check in · Room ${s.roomNumber}`} sub={`${s.guestName} · ${istTime(s.start)} → ${istTime(s.end)} (${hoursLabel(s.hours)})`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "checkin", guest: { idType: g.idType, idNumber: g.idNumber, address: g.address || undefined } })) onClose();
        }}
        className="space-y-3"
      >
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
        <p className="text-xs text-gray-500">Time is counted from check-in. The guest leaves by {istTime(s.end)} as booked.</p>
        <div className="flex gap-2 pt-1">
          <button disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "Checking in..." : "Check in"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// Check-out — jitna ruka uska kiraya (zyada ruka toh agla slab), discount, GST, paisa, phir bill
export function CheckoutModal({ s, data, nowMs, busy, onClose, act }: { s: HourlyStay; data: HourlyData; nowMs: number; busy: boolean; onClose: () => void; act: Act }) {
  const from = Date.parse(s.checkedInAt ?? s.start);
  const stayed = Math.max(0, Math.round((nowMs - from) / 60_000));
  const charge = checkoutCharge({ hours: s.hours, rate: s.rate, roomTypeId: s.roomTypeId }, s.fullDayRate, stayed, data.graceMinutes, data.rates);
  const [discount, setDiscount] = useState("");
  const disc = Math.min(charge.rate, Number(discount) || 0);
  const tax = roomTax(charge.rate - disc, 1, data.tax);
  const firstDue = Math.max(0, Math.round((tax.roomTotal - s.paid) * 100) / 100);
  const [amount, setAmount] = useState(String(firstDue));
  const [method, setMethod] = useState("CASH");
  const [allowDue, setAllowDue] = useState(false);
  const due = Math.round((tax.roomTotal - s.paid - (Number(amount) || 0)) * 100) / 100;

  return (
    <Modal title={`Check out · Room ${s.roomNumber}`} sub={`${s.guestName} · ${s.stayNumber}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await act({ action: "checkout", discount: disc, payment: Number(amount) > 0 ? { amount: Number(amount), method } : undefined, allowDue });
          if (ok) {
            window.open(`/hotel/print/hourly-bill/${s.id}`, "_blank");
            onClose();
          }
        }}
        className="space-y-3 text-sm"
      >
        <div className="space-y-0.5">
          <Row label="Booked time" value={`${istTime(s.start)} → ${istTime(s.end)} (${hoursLabel(s.hours)})`} />
          <Row label="Actual stay" value={`${istTime(from)} → ${istTime(nowMs)} (${durLabel(stayed)})`} strong />
        </div>
        {charge.longer ? (
          <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-900 p-2">
            Stayed {durLabel(charge.extraMinutes)} longer than booked, so the {charge.label.replace(" (stayed longer)", "")} is used ({inr(charge.rate)}; booked {inr(s.rate)}). You can still give a discount.
          </p>
        ) : charge.extraMinutes > 0 ? (
          <p className="text-xs text-gray-500">{durLabel(charge.extraMinutes)} over the booked time is within the {data.graceMinutes}-minute grace, so no extra charge.</p>
        ) : stayed < s.hours * 60 ? (
          <p className="text-xs text-gray-500">Leaving before the booked time. The booked rate stays.</p>
        ) : null}

        <label className="block font-medium text-gray-700">
          Discount (₹)
          <input type="number" min={0} className={`${input} mt-1`} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" disabled={!data.canDiscount} />
          {!data.canDiscount && <span className="block text-xs font-normal text-gray-500 mt-1">Only the owner, or staff allowed to give discounts, can give a discount.</span>}
        </label>

        <div className="rounded-xl bg-gray-50 border p-3">
          <Row label={`Room rent · ${charge.label}`} value={inr(charge.rate)} />
          {disc > 0 && <Row label="Discount" value={inr(-disc)} />}
          {tax.roomService > 0 && <Row label={`Service charge ${tax.servicePercent}%`} value={inr(tax.roomService)} />}
          {tax.taxAmount > 0 && <Row label={`GST ${tax.taxPercent}%`} value={inr(tax.taxAmount)} muted />}
          <div className="border-t mt-1 pt-1"><Row label="Total" value={inr(tax.roomTotal)} strong /></div>
          {s.paid !== 0 && <p className="flex justify-between text-green-700 pt-0.5"><span>Already paid</span><span>{inr(s.paid)}</span></p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">
            Collect now (₹)
            <input type="number" min={0} className={`${input} mt-1`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="font-medium text-gray-700">
            Paid by
            <select className={`${input} mt-1`} value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
        {due > 0.5 ? (
          <label className="flex items-start gap-2 text-red-700">
            <input type="checkbox" checked={allowDue} onChange={(e) => setAllowDue(e.target.checked)} className="mt-0.5" />
            <span>{inr(due)} will stay due. Allow check-out with pending amount.</span>
          </label>
        ) : due < -0.5 ? (
          <p className="text-amber-700">Guest paid {inr(-due)} extra. Give it back.</p>
        ) : (
          <p className="text-green-700 font-medium">Fully paid</p>
        )}

        <div className="flex gap-2 pt-1">
          <button disabled={busy || (due > 0.5 && !allowDue)} className={`${btnPrimary} flex-1`}>{busy ? "Checking out..." : "Check out & bill"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// Ghante badlo — guest ne aur ruk na hai (ya reservation ke ghante kam / zyada)
export function ExtendModal({ s, data, busy, onClose, act }: { s: HourlyStay; data: HourlyData; busy: boolean; onClose: () => void; act: Act }) {
  const [hours, setHours] = useState(String(s.hours));
  const h = Math.min(24, Math.max(1, parseInt(hours, 10) || s.hours));
  const slab = slabFor(data.rates, s.roomTypeId, s.fullDayRate, h);
  const [rate, setRate] = useState("");
  const end = Date.parse(s.start) + h * 3600_000;
  const price = rate !== "" ? Number(rate) || 0 : slab.rate;
  const lower = rate !== "" && price < slab.rate;
  return (
    <Modal title={`Change hours · Room ${s.roomNumber}`} sub={`${s.guestName} · now ${hoursLabel(s.hours)}, out by ${istTime(s.end)}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "extend", hours: h, rate: rate === "" ? undefined : price })) onClose();
        }}
        className="space-y-3 text-sm"
      >
        <div className="flex flex-wrap gap-2">
          {HOURLY_SLABS.map((x) => (
            <button
              type="button"
              key={x}
              onClick={() => {
                setHours(String(x));
                setRate("");
              }}
              aria-pressed={h === x}
              className={`h-10 px-3 rounded-lg border font-medium ${h === x ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white hover:bg-gray-50"}`}
            >
              {hoursLabel(x)}
            </button>
          ))}
        </div>
        <label className="block font-medium text-gray-700">
          Total hours
          <input type="number" min={1} max={24} className={`${input} mt-1`} value={hours} onChange={(e) => { setHours(e.target.value); setRate(""); }} required />
        </label>
        <div className="rounded-xl bg-[#E8F3FE] border border-blue-200 p-3 text-[#0B2545]">
          <p>New check-out: <b>{istTime(end)}</b></p>
          <p>Rate: <b>{inr(price)}</b> <span className="text-xs">({rate !== "" ? "your rate" : slab.label}, without GST)</span></p>
        </div>
        <label className="block font-medium text-gray-700">
          Your rate (₹, optional)
          <input type="number" min={0} className={`${input} mt-1`} value={rate} onChange={(e) => setRate(e.target.value)} placeholder={String(slab.rate)} />
        </label>
        {lower && !data.canDiscount && <p className="text-xs text-red-700">Only the owner, or staff allowed to give discounts, can set a rate below the {slab.label}.</p>}
        <div className="flex gap-2 pt-1">
          <button disabled={busy || (lower && !data.canDiscount)} className={`${btnPrimary} flex-1`}>{busy ? "Saving..." : "Save"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// Baaki paisa (check-out ke baad) ya advance
export function PayModal({ s, busy, onClose, act }: { s: HourlyStay; busy: boolean; onClose: () => void; act: Act }) {
  const [amount, setAmount] = useState(String(Math.max(0, s.due ?? 0)));
  const [method, setMethod] = useState("CASH");
  return (
    <Modal title={`Collect payment · Room ${s.roomNumber}`} sub={`${s.guestName} · ${s.billNumber ?? s.stayNumber}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "pay", amount: Number(amount), method })) onClose();
        }}
        className="space-y-3 text-sm"
      >
        {s.due != null && <p className="text-red-700">Due: {inr(s.due)}</p>}
        <div className="grid grid-cols-2 gap-3">
          <label className="font-medium text-gray-700">
            Amount (₹)
            <input type="number" min={1} className={`${input} mt-1`} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
          <label className="font-medium text-gray-700">
            Paid by
            <select className={`${input} mt-1`} value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2 pt-1">
          <button disabled={busy || !(Number(amount) > 0)} className={`${btnPrimary} flex-1`}>{busy ? "Saving..." : "Save payment"}</button>
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
