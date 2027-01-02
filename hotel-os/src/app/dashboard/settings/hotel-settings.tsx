"use client";

import { Amenities } from "./amenities";

// Settings page pe hotel ka hissa (GST, service charge, check-in/out samay).
// Save Settings page ka common button karta hai; yahan sirf fields.

export interface HotelSettingsValue {
  gstNumber: string;
  // off = GST nahi, slab = sarkari 5% / 18%, fixed = owner ka %
  roomGstMode: "off" | "slab" | "fixed";
  roomGstRate: string;
  extrasGstPercent: string;
  extrasGstIncluded: boolean;
  serviceChargePercent: string;
  serviceOnExtras: boolean;
  checkInTime: string;
  checkOutTime: string;
  weekendDays: number[];
  // "off" ya "0".."23"
  reportHour: string;
  // Advanced billing — AADANT28 admin chalu karta hai (yahan sirf dikhta hai); limit aur plan ka GST owner bhare
  advancedBilling: boolean;
  roomTariffCap: string;
  planGstPercent: string;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const field = "w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

// Tax & charges — owner hi badle (staff ko sirf dikhe)
function TaxCharges({ value, onChange, isOwner }: { value: HotelSettingsValue; onChange: (patch: Partial<HotelSettingsValue>) => void; isOwner: boolean }) {
  const pctField = `${field} max-w-[8rem]`;
  return (
    <div className="bg-white rounded-xl border p-6 space-y-5 mb-6">
      <div>
        <h2 className="font-semibold text-gray-900">Tax & charges</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          {isOwner ? "You decide what goes on the guest's bill. Changes apply to new check-outs; bills already made stay the same." : "Only the owner can change these."}
        </p>
      </div>
      <fieldset disabled={!isOwner} className="space-y-5 disabled:opacity-70">
        <div>
          <label htmlFor="hotel-gst" className="block text-sm font-medium text-gray-700 mb-1">GST Number</label>
          <input id="hotel-gst" type="text" value={value.gstNumber} onChange={(e) => onChange({ gstNumber: e.target.value })} className={field} />
        </div>

        <div>
          <label htmlFor="hotel-room-gst" className="block text-sm font-medium text-gray-700 mb-1">GST on room rent</label>
          <div className="flex flex-wrap items-center gap-3">
            <select id="hotel-room-gst" value={value.roomGstMode} onChange={(e) => onChange({ roomGstMode: e.target.value as HotelSettingsValue["roomGstMode"] })} className={`${field} max-w-xs`}>
              <option value="off">No GST</option>
              <option value="slab">Government slab (5% / 18%)</option>
              <option value="fixed">My own rate</option>
            </select>
            {value.roomGstMode === "fixed" && (
              <span className="flex items-center gap-2">
                <input aria-label="Room GST %" type="number" min={0} max={28} step="0.01" value={value.roomGstRate} onChange={(e) => onChange({ roomGstRate: e.target.value })} className={pctField} />
                <span className="text-sm text-gray-600">%</span>
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {value.roomGstMode === "slab"
              ? "By the rate per night: up to ₹7,500 = 5%, above ₹7,500 = 18%. Meal plan is part of the room rent. "
              : value.roomGstMode === "fixed"
                ? "This rate on every room bill. Meal plan is part of the room rent. "
                : "Choose this if you are not GST registered. "}
            Shown as CGST + SGST on the bill.
          </p>
        </div>

        <div>
          <label htmlFor="hotel-extras-gst" className="block text-sm font-medium text-gray-700 mb-1">GST on extra charges (food, laundry, minibar…)</label>
          <span className="flex items-center gap-2">
            <input id="hotel-extras-gst" type="number" min={0} max={28} step="0.01" value={value.extrasGstPercent} onChange={(e) => onChange({ extrasGstPercent: e.target.value })} className={pctField} placeholder="0" />
            <span className="text-sm text-gray-600">% (0 = no GST)</span>
          </span>
          {Number(value.extrasGstPercent) > 0 && (
            <div className="mt-2 space-y-1.5 text-sm">
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="radio" name="extras-gst" checked={value.extrasGstIncluded} onChange={() => onChange({ extrasGstIncluded: true })} className="mt-1 accent-[#1E6FD9]" />
                <span>Prices already include GST <span className="text-gray-500">(₹100 stays ₹100; the bill shows the GST inside it)</span></span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="radio" name="extras-gst" checked={!value.extrasGstIncluded} onChange={() => onChange({ extrasGstIncluded: false })} className="mt-1 accent-[#1E6FD9]" />
                <span>Add GST on top <span className="text-gray-500">(₹100 + {Number(value.extrasGstPercent)}% GST)</span></span>
              </label>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="hotel-service" className="block text-sm font-medium text-gray-700 mb-1">Service charge</label>
          <span className="flex items-center gap-2">
            <input id="hotel-service" type="number" min={0} max={30} step="0.01" value={value.serviceChargePercent} onChange={(e) => onChange({ serviceChargePercent: e.target.value })} className={pctField} placeholder="0" />
            <span className="text-sm text-gray-600">% (0 = no service charge)</span>
          </span>
          {Number(value.serviceChargePercent) > 0 && (
            <label className="flex items-start gap-2 mt-2 text-sm cursor-pointer">
              <input type="checkbox" checked={value.serviceOnExtras} onChange={(e) => onChange({ serviceOnExtras: e.target.checked })} className="w-4 h-4 mt-0.5 accent-[#1E6FD9]" />
              <span>Also on extra charges <span className="text-gray-500">(otherwise only on room rent)</span></span>
            </label>
          )}
          <p className="text-xs text-gray-500 mt-1">Added after the discount. GST is charged on the service charge at the same rate as the room / extras.</p>
        </div>
      </fieldset>
    </div>
  );
}

// Advanced billing — tariff + meal plan alag, amenities. Sirf un hotels ko dikhta hai jinke liye chalu hai
function AdvancedBilling({ value, onChange, isOwner }: { value: HotelSettingsValue; onChange: (patch: Partial<HotelSettingsValue>) => void; isOwner: boolean }) {
  return (
    <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
      <div>
        <h2 className="font-semibold text-gray-900">Advanced billing</h2>
        <p className="text-xs text-gray-500 mt-0.5">Room tariff and meal plan as separate lines, amenities on the room bill, SAC summary and B2B bills.</p>
      </div>
      <fieldset disabled={!isOwner} className="grid grid-cols-1 sm:grid-cols-2 gap-4 disabled:opacity-70">
        <div>
          <label htmlFor="hotel-cap" className="block text-sm font-medium text-gray-700 mb-1">Room tariff limit per night (₹, with GST)</label>
          <input id="hotel-cap" type="number" min={0} step="0.01" value={value.roomTariffCap} onChange={(e) => onChange({ roomTariffCap: e.target.value })} className={field} placeholder="No limit" />
          <p className="text-xs text-gray-500 mt-1">When a booking has a gross tariff, the room part stays within this and the rest is billed as meal plan. Ask your CA what limit is right for you.</p>
        </div>
        <div>
          <label htmlFor="hotel-plan-gst" className="block text-sm font-medium text-gray-700 mb-1">GST on the meal plan part (%)</label>
          <input id="hotel-plan-gst" type="number" min={0} max={28} step="0.01" value={value.planGstPercent} onChange={(e) => onChange({ planGstPercent: e.target.value })} className={`${field} max-w-[8rem]`} />
          <p className="text-xs text-gray-500 mt-1">Shown as CGST + SGST under the Plan line (SAC 996331).</p>
        </div>
      </fieldset>
      <Amenities canEdit />
    </div>
  );
}

export function HotelSettings({ value, onChange, isOwner }: { value: HotelSettingsValue; onChange: (patch: Partial<HotelSettingsValue>) => void; isOwner: boolean }) {
  return (
    <>
    <TaxCharges value={value} onChange={onChange} isOwner={isOwner} />
    {value.advancedBilling && <AdvancedBilling value={value} onChange={onChange} isOwner={isOwner} />}
    <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
      <h2 className="font-semibold text-gray-900">Rooms & timings</h2>
      <div>
        <p className="block text-sm font-medium text-gray-700 mb-1">Weekend nights (weekend rate applies)</p>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => {
            const on = value.weekendDays.includes(i);
            return (
              <button type="button" key={d} aria-pressed={on}
                onClick={() => onChange({ weekendDays: on ? value.weekendDays.filter((x) => x !== i) : [...value.weekendDays, i].sort() })}
                className={`h-9 px-3 rounded-lg border text-sm font-medium ${on ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white"}`}>
                {d}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-gray-500 mt-1">The night of the day you pick. Fri + Sat = guests staying Friday night and Saturday night.</p>
      </div>
      <div className="max-w-sm">
        <label htmlFor="hotel-report" className="block text-sm font-medium text-gray-700 mb-1">Daily report (phone notification + email to owner)</label>
        <select id="hotel-report" value={value.reportHour} onChange={(e) => onChange({ reportHour: e.target.value })} className={field}>
          <option value="off">Off</option>
          {[18, 19, 20, 21, 22, 23].map((h) => (
            <option key={h} value={String(h)}>{h - 12} pm</option>
          ))}
        </select>
        <p className="text-xs text-gray-500 mt-1">Rooms filled, income, money received, tomorrow&apos;s arrivals and check-outs.</p>
      </div>
      <div className="grid grid-cols-2 gap-4 max-w-sm">
        <div>
          <label htmlFor="hotel-in" className="block text-sm font-medium text-gray-700 mb-1">Check-in time</label>
          <input id="hotel-in" type="time" value={value.checkInTime} onChange={(e) => onChange({ checkInTime: e.target.value })} className={field} />
        </div>
        <div>
          <label htmlFor="hotel-out" className="block text-sm font-medium text-gray-700 mb-1">Check-out time</label>
          <input id="hotel-out" type="time" value={value.checkOutTime} onChange={(e) => onChange({ checkOutTime: e.target.value })} className={field} />
        </div>
      </div>
    </div>
    </>
  );
}
