"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileSpreadsheet, Globe, Printer } from "lucide-react";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, shortDate } from "@/lib/hotel/ui";
import { DateFilter, type DateRange } from "../date-filter";

// Guest register — hotel register / police ke liye. Print, Excel, aur videshi guest ka Form C page
interface Row {
  no: number;
  bookingId: string;
  bookingNumber: string;
  checkedIn: string;
  checkedOut: string;
  name: string;
  phone: string;
  address: string;
  idType: string;
  idNumber: string;
  nationality: string;
  foreign: boolean;
  passportNo: string;
  visaNo: string;
  room: string;
  guests: string;
  // Saath ruke baaki guests — "Ravi (Aadhaar 1234); ..."
  otherGuests: string;
}

export default function GuestRegisterPage() {
  const [range, setRange] = useState<DateRange>(null);
  const [data, setData] = useState<{ from: string; to: string; rows: Row[] } | null>(null);

  useEffect(() => {
    setData(null);
    const q = range ? `?from=${range.from}&to=${range.to}` : "";
    api<{ from: string; to: string; rows: Row[] }>(`/hotel/api/guest-register${q}`).then((r) => {
      if (r.ok) setData(r.data);
      else toast.error(r.error);
    });
  }, [range]);

  return (
    <div>
      <style>{`@media print { aside, .no-print, [data-sonner-toaster] { display: none !important } main { margin: 0 !important; padding: 0 !important } @page { size: A4 landscape; margin: 8mm } }`}</style>
      <div className="no-print flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Guest register</h1>
          <p className="text-gray-500 text-sm">Every guest checked in on these dates — for your register and police records. Empty filter = this month.</p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => window.print()} className={`${btnSoft} inline-flex items-center gap-2`}><Printer className="w-4 h-4" aria-hidden="true" /> Print</button>
            <a href={`/hotel/api/guest-register?from=${data.from}&to=${data.to}&format=xlsx`} className={`${btnPrimary} inline-flex items-center gap-2`}>
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" /> Excel
            </a>
          </div>
        )}
      </div>
      <div className="no-print mb-4"><DateFilter value={range} onChange={setRange} /></div>

      {!data ? (
        <PageSkeleton />
      ) : (
        <>
          <h2 className="hidden print:block text-lg font-bold mb-2">Guest register · {shortDate(data.from)} – {shortDate(data.to)}</h2>
          {data.rows.length === 0 ? (
            <p className="bg-white rounded-xl border p-8 text-center text-gray-500">No check-ins on these dates.</p>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-sm min-w-[1000px]">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-xs text-gray-500 uppercase">
                    {["#", "Check-in", "Check-out", "Name", "Mobile", "Address", "ID", "Nationality", "Room", "Guests", ""].map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.rows.map((r) => (
                    <tr key={r.bookingId} className="align-top">
                      <td className="px-3 py-2">{r.no}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.checkedIn}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.checkedOut || "—"}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{r.name}</span>
                        {r.otherGuests && <span className="block text-xs text-gray-500">With: {r.otherGuests}</span>}
                      </td>
                      <td className="px-3 py-2">{r.phone}</td>
                      <td className="px-3 py-2">{r.address || "—"}</td>
                      <td className="px-3 py-2">{r.idType}: {r.idNumber}{r.passportNo ? ` · Passport ${r.passportNo}` : ""}</td>
                      <td className="px-3 py-2">{r.nationality}</td>
                      <td className="px-3 py-2">{r.room}</td>
                      <td className="px-3 py-2">{r.guests}</td>
                      <td className="px-3 py-2 no-print">
                        {r.foreign && (
                          <a href={`/hotel/print/form-c/${r.bookingId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1558B0] font-medium whitespace-nowrap">
                            <Globe className="w-3.5 h-3.5" aria-hidden="true" /> Form C
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
