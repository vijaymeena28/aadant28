import type { InvLine, SacRow } from "@/lib/hotel/invoice";
import { rupeesInWords } from "@/lib/hotel/invoice";
import { PrintButton } from "./[id]/print-button";

// Advanced billing ka invoice (ek room ya judi hui rooms) — upar beech mein logo, "Tax Invoice", din-wise lines, SAC summary, settlement.
const amt = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" });

export interface LedgerInvoiceProps {
  hotel: { name: string; logo: string | null; address: string; phone: string | null; email?: string | null; gstNumber: string | null };
  title: string;
  // Baayi taraf: guest / company; daayi taraf: invoice ki jaankari
  left: { label: string; value: string }[];
  right: { label: string; value: string }[];
  lines: InvLine[];
  sac: SacRow[];
  total: number;
  paid: number;
  settlement: { method: string; amount: number }[];
  upi?: { qr: string; payeeName: string; upiId: string } | null;
}

export function LedgerInvoice({ hotel, title, left, right, lines, sac, total, paid, settlement, upi }: LedgerInvoiceProps) {
  const due = Math.round((total - paid) * 100) / 100;
  const debits = Math.round(lines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
  // Lines mein baant-te waqt paise ka farq — total wahi jo bill ka hai
  const roundOff = Math.round((total - debits) * 100) / 100;
  const t = sac.reduce((s, r) => ({ taxable: s.taxable + r.taxable, cgst: s.cgst + r.cgst, sgst: s.sgst + r.sgst, tax: s.tax + r.tax }), { taxable: 0, cgst: 0, sgst: 0, tax: 0 });
  const th = "py-1.5 px-2 font-semibold text-left";
  const td = "py-1 px-2 align-top";

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-6 print:py-0 px-3">
      <style>{`@media print { @page { size: A4; margin: 10mm } }`}</style>
      <div className="mx-auto max-w-3xl bg-white rounded-xl print:rounded-none shadow print:shadow-none p-6 sm:p-8 text-[13px] text-gray-900">
        <div className="text-center pb-3">
          {hotel.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hotel.logo} alt="" className="h-20 max-w-[220px] object-contain mx-auto mb-2" />
          )}
          <p className="text-xl font-bold">{hotel.name}</p>
          {hotel.address && <p className="text-gray-700">{hotel.address}</p>}
          <p className="text-gray-700">{[hotel.phone ? `Phone: ${hotel.phone}` : "", hotel.email ? `Email: ${hotel.email}` : ""].filter(Boolean).join(" · ")}</p>
          {hotel.gstNumber && <p className="text-gray-700">GSTIN: {hotel.gstNumber}</p>}
        </div>

        <div className="border border-gray-400">
          <p className="text-center font-bold text-base border-b border-gray-400 py-1">{title}</p>
          <div className="grid grid-cols-5 border-b border-gray-400">
            <div className="col-span-3 p-2 space-y-0.5">
              {left.map((r) => (
                <div key={r.label} className="flex gap-2">
                  <span className="w-28 shrink-0 font-semibold">{r.label}</span>
                  <span className="break-words min-w-0">: {r.value}</span>
                </div>
              ))}
            </div>
            <div className="col-span-2 p-2 space-y-0.5 border-l border-gray-400">
              {right.map((r) => (
                <div key={r.label} className="flex gap-2">
                  <span className="w-28 shrink-0 font-semibold">{r.label}</span>
                  <span className="break-words min-w-0">: {r.value}</span>
                </div>
              ))}
            </div>
          </div>

          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-400">
                <th className={th}>Date</th>
                <th className={th}>SAC code</th>
                <th className={th}>Description</th>
                <th className={`${th} text-right`}>Debit</th>
                <th className={`${th} text-right`}>Credit</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} className={l.sub ? "text-gray-600" : ""}>
                  <td className={`${td} whitespace-nowrap`}>{day(l.date)}</td>
                  <td className={td}>{l.sac ?? ""}</td>
                  <td className={td}>{l.text}</td>
                  <td className={`${td} text-right whitespace-nowrap`}>{l.debit ? amt(l.debit) : l.credit ? "" : "0.00"}</td>
                  <td className={`${td} text-right whitespace-nowrap`}>{l.credit ? amt(l.credit) : ""}</td>
                </tr>
              ))}
              {roundOff !== 0 && (
                <tr>
                  <td className={td} colSpan={2} />
                  <td className={td}>Round off</td>
                  <td className={`${td} text-right`}>{amt(roundOff)}</td>
                  <td className={td} />
                </tr>
              )}
              <tr className="border-t border-gray-400 font-bold">
                <td className={td} colSpan={2} />
                <td className={`${td} text-right`}>Grand total</td>
                <td className={`${td} text-right whitespace-nowrap`}>{amt(total)}</td>
                <td className={`${td} text-right whitespace-nowrap`}>{amt(paid)}</td>
              </tr>
              <tr className="font-bold">
                <td className={td} colSpan={2} />
                <td className={`${td} text-right`}>{due > 0.5 ? "Balance due" : due < -0.5 ? "Extra paid" : "Balance"}</td>
                <td className={`${td} text-right whitespace-nowrap`} colSpan={2}>{amt(Math.abs(due))}{due > 0.5 ? " Dr" : due < -0.5 ? " Cr" : ""}</td>
              </tr>
            </tbody>
          </table>
          <p className="px-2 py-1.5 border-t border-gray-400"><b>Amount in words:</b> {rupeesInWords(total)}</p>

          {sac.length > 0 && (
            <table className="w-full border-t border-gray-400 break-inside-avoid">
              <thead>
                <tr className="border-b border-gray-400">
                  <th className={th}>HSN/SAC</th>
                  <th className={`${th} text-right`}>Taxable amt</th>
                  <th className={`${th} text-right`}>CGST %</th>
                  <th className={`${th} text-right`}>CGST</th>
                  <th className={`${th} text-right`}>SGST %</th>
                  <th className={`${th} text-right`}>SGST</th>
                  <th className={`${th} text-right`}>Total tax</th>
                </tr>
              </thead>
              <tbody>
                {sac.map((r) => (
                  <tr key={`${r.sac}-${r.percent}`}>
                    <td className={td}>{r.sac}</td>
                    <td className={`${td} text-right`}>{amt(r.taxable)}</td>
                    <td className={`${td} text-right`}>{r.percent / 2}%</td>
                    <td className={`${td} text-right`}>{amt(r.cgst)}</td>
                    <td className={`${td} text-right`}>{r.percent / 2}%</td>
                    <td className={`${td} text-right`}>{amt(r.sgst)}</td>
                    <td className={`${td} text-right`}>{amt(r.tax)}</td>
                  </tr>
                ))}
                <tr className="border-t border-gray-400 font-bold">
                  <td className={td}>Total</td>
                  <td className={`${td} text-right`}>{amt(t.taxable)}</td>
                  <td className={td} />
                  <td className={`${td} text-right`}>{amt(t.cgst)}</td>
                  <td className={td} />
                  <td className={`${td} text-right`}>{amt(t.sgst)}</td>
                  <td className={`${td} text-right`}>{amt(t.tax)}</td>
                </tr>
              </tbody>
            </table>
          )}
          {t.tax > 0 && <p className="px-2 py-1.5 border-t border-gray-400"><b>Tax amount in words:</b> {rupeesInWords(t.tax)}</p>}

          {settlement.length > 0 && (
            <div className="border-t border-gray-400 px-2 py-1.5 break-inside-avoid">
              <p className="font-bold">Settlement</p>
              {settlement.map((s) => (
                <div key={s.method} className="flex justify-between max-w-xs">
                  <span>{s.method}</span>
                  <span>{amt(s.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between max-w-xs font-bold border-t mt-0.5 pt-0.5">
                <span>Settlement total</span>
                <span>{amt(paid)}</span>
              </div>
            </div>
          )}
        </div>

        {upi && (
          <div className="mt-4 flex items-center gap-4 border rounded-xl p-3 break-inside-avoid">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={upi.qr} alt="UPI QR code" className="w-28 h-28" />
            <div>
              <p className="font-semibold">Scan to pay ₹{amt(due)} by UPI</p>
              <p className="text-gray-600">{upi.payeeName} · {upi.upiId}</p>
            </div>
          </div>
        )}

        <div className="flex justify-between mt-14 font-semibold break-inside-avoid">
          <span className="border-t border-gray-500 pt-1 px-4">Cashier signature</span>
          <span className="border-t border-gray-500 pt-1 px-4">Guest signature</span>
        </div>
        <p className="text-center text-gray-500 mt-6">Thank you for staying with us!</p>
        <PrintButton />
      </div>
    </div>
  );
}
