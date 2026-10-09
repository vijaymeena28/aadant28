"use client";

// Settings page pe hotel ka hissa (GST on room rent, check-in/out samay).
// Save Settings page ka common button karta hai; yahan sirf fields.

export interface HotelSettingsValue {
  gstNumber: string;
  roomGstEnabled: boolean;
  checkInTime: string;
  checkOutTime: string;
  weekendDays: number[];
  // "off" ya "0".."23"
  reportHour: string;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const field = "w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

export function HotelSettings({ value, onChange }: { value: HotelSettingsValue; onChange: (patch: Partial<HotelSettingsValue>) => void }) {
  return (
    <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
      <h2 className="font-semibold text-gray-900">Rooms, tax & timings</h2>
      <div>
        <label htmlFor="hotel-gst" className="block text-sm font-medium text-gray-700 mb-1">GST Number</label>
        <input id="hotel-gst" type="text" value={value.gstNumber} onChange={(e) => onChange({ gstNumber: e.target.value })} className={field} />
      </div>
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={value.roomGstEnabled} onChange={(e) => onChange({ roomGstEnabled: e.target.checked })} className="w-4 h-4 mt-0.5 accent-[#1E6FD9]" />
        <span>
          <span className="text-sm font-medium text-gray-900">Charge GST on room rent</span>
          <span className="block text-xs text-gray-500">
            Applied automatically by the rate per night: up to ₹7,500 = 5%, above ₹7,500 = 18% (split as CGST + SGST on the bill). Turn on only if you are GST registered.
          </span>
        </span>
      </label>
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
  );
}
