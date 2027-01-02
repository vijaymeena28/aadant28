import { MEAL_LABEL, isMealPlan } from "@/lib/hotel/meal-plans";
import { db } from "@/lib/db";
import { computeBill, finalBill } from "@/lib/hotel";
import { TAX_SELECT, extrasTaxLines, half, readTax } from "@/lib/hotel/tax";
import { getPaySettings, payOptions, upiInfo } from "@/lib/hotel/pay";
import { invoiceLines, sacRows, type SacRow } from "@/lib/hotel/invoice";
import { LedgerInvoice } from "../ledger-invoice";
import { PrintButton } from "./print-button";

const ID_LABEL: Record<string, string> = { AADHAAR: "Aadhaar", DL: "Driving licence", PASSPORT: "Passport", VOTER: "Voter ID", OTHER: "ID" };

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// Asli samay (timestamp) — IST mein
const fmtDay = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const fmtTime = (d: Date | null) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");

// Hotel bill — staff ka print page aur guest ka WhatsApp link (/hotel/bill/<token>) dono yahi dikhate hain.
// showGuestId = false — guest ke link pe ID number nahi (link aage forward ho sakta hai)
export async function BillView({ where, showGuestId = true }: { where: { id?: string; publicToken?: string; restaurantId?: string }; showGuestId?: boolean }) {
  const b = await db.booking.findFirst({
    where,
    include: {
      guest: true,
      room: { select: { number: true } },
      roomType: { select: { name: true } },
      charges: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
      outlet: { select: { name: true, address: true, city: true, phone: true } },
    },
  });
  if (!b) return <p className="p-6 text-center text-gray-500">Bill not found.</p>;

  const hotel = await db.restaurant.findUnique({
    where: { id: b.restaurantId },
    select: { name: true, logo: true, address: true, city: true, phone: true, email: true, gstNumber: true, ...TAX_SELECT },
  });
  if (!hotel) return null;

  const final = b.status === "CHECKED_OUT" && b.total != null;
  // Check-out ho gaya toh save hua bill (baad mein GST / service charge setting badle toh bhi wahi)
  const tax = readTax(hotel);
  const bill = finalBill(computeBill(b, tax), b);
  const xt = extrasTaxLines(bill);
  // Kisi charge ka apna GST % (amenity) — ek hi % likhna galat hoga
  const ownRates = b.charges.some((c) => c.gstPercent != null);

  // Baaki rakam ho aur UPI chalu ho — bill pe scan karke pay
  const pay = await getPaySettings(b.restaurantId);
  const upi = bill.due > 0.5 && pay && payOptions(pay).upi ? await upiInfo(pay, bill.due, `Bill ${b.billNumber ?? b.bookingNumber}`, hotel.name) : null;

  const address = [b.outlet.address || hotel.address, b.outlet.city || hotel.city].filter(Boolean).join(", ");
  const phone = b.outlet.phone || hotel.phone;

  // Advanced billing — har rakam ki apni line, SAC summary, B2B (company ka naam + GSTIN)
  if (tax.advanced) {
    const rows = new Map<string, SacRow>();
    const lines = invoiceLines(b, bill, b.room.number, rows);
    // Judi hui rooms (group booking)
    const linked = b.groupId
      ? (await db.booking.findMany({ where: { groupId: b.groupId, id: { not: b.id }, status: { in: ["RESERVED", "CHECKED_IN", "CHECKED_OUT"] } }, select: { room: { select: { number: true } } } })).map((x) => x.room.number)
      : [];
    const byMethod = new Map<string, number>();
    for (const p of b.payments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + Number(p.amount));
    const b2b = !!(b.billToName || b.billToGstin);
    return (
      <LedgerInvoice
        hotel={{ name: hotel.name, logo: hotel.logo, address, phone, email: hotel.email, gstNumber: hotel.gstNumber }}
        title={final ? (bill.taxAmount + bill.planTax + bill.extrasTax > 0 ? "Tax Invoice" : "Bill") : "Proforma Invoice"}
        left={[
          { label: "Guest", value: b.guest.name },
          { label: "Mobile", value: b.guest.phone },
          ...(b.guest.address ? [{ label: "Address", value: b.guest.address }] : []),
          ...(showGuestId && b.guest.idNumber ? [{ label: ID_LABEL[b.guest.idType ?? "OTHER"] ?? "ID", value: b.guest.idNumber }] : []),
          ...(b2b
            ? [
                { label: "Company", value: b.billToName || "-" },
                ...(b.billToGstin ? [{ label: "Company GSTIN", value: b.billToGstin }] : []),
                ...(b.billToAddress ? [{ label: "Company address", value: b.billToAddress }] : []),
              ]
            : []),
          ...(linked.length ? [{ label: "Linked rooms", value: linked.sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).join(", ") }] : []),
        ]}
        right={[
          { label: "Invoice no", value: b.billNumber ?? "-" },
          { label: "Invoice date", value: fmtTime(b.checkedOutAt ?? new Date()) },
          { label: "Arrival", value: b.checkedInAt ? fmtTime(b.checkedInAt) : fmtDate(b.checkIn) },
          { label: "Departure", value: b.checkedOutAt ? fmtTime(b.checkedOutAt) : fmtDate(b.checkOut) },
          { label: "Pax", value: `${b.adults + b.children} (A: ${b.adults} C: ${b.children})` },
          { label: "Room no", value: b.room.number },
          { label: "Nights", value: String(bill.nights) },
          { label: "Booking no", value: b.bookingNumber },
          { label: "Room type / plan", value: `${b.roomType.name} / ${b.mealPlan}` },
        ]}
        lines={lines}
        sac={sacRows(rows)}
        total={bill.total}
        paid={bill.paid}
        settlement={Array.from(byMethod, ([method, amount]) => ({ method, amount }))}
        upi={upi}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-6 print:py-0 px-3">
      <style>{`@media print { @page { size: A4; margin: 12mm } }`}</style>
      <div className="mx-auto max-w-2xl bg-white rounded-xl print:rounded-none shadow print:shadow-none p-6 sm:p-8 text-sm text-gray-900">
        {hotel.logo && (
          // Logo upar beech mein, bada — har hotel ka apna
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hotel.logo} alt="" className="h-20 max-w-[220px] object-contain mx-auto mb-3" />
        )}
        <div className="flex items-start justify-between gap-4 border-b pb-4">
          <div className="flex items-start gap-3">
            <div>
              <p className="text-xl font-bold">{hotel.name}</p>
              {address && <p className="text-gray-600">{address}</p>}
              {phone && <p className="text-gray-600">Phone: {phone}</p>}
              {hotel.gstNumber && <p className="text-gray-600">GSTIN: {hotel.gstNumber}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">{final ? (bill.taxAmount + bill.extrasTax > 0 ? "TAX INVOICE" : "BILL") : "PROFORMA"}</p>
            {b.billNumber && <p>No. {b.billNumber}</p>}
            <p className="text-gray-600">{b.bookingNumber}</p>
            <p className="text-gray-600">{fmtDay(b.checkedOutAt ?? new Date())}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-4 border-b">
          <div>
            <p className="text-xs uppercase text-gray-500 mb-1">Guest</p>
            <p className="font-semibold">{b.guest.name}</p>
            <p>{b.guest.phone}</p>
            {b.guest.address && <p className="text-gray-600">{b.guest.address}</p>}
            {showGuestId && b.guest.idNumber && <p className="text-gray-600">{ID_LABEL[b.guest.idType ?? "OTHER"] ?? "ID"}: {b.guest.idNumber}</p>}
          </div>
          <div>
            <p className="text-xs uppercase text-gray-500 mb-1">Stay</p>
            <p>Room {b.room.number} · {b.roomType.name}</p>
            <p>{fmtDate(b.checkIn)} → {fmtDate(b.checkOut)} ({bill.nights} night{bill.nights === 1 ? "" : "s"})</p>
            <p className="text-gray-600">{b.adults} adult{b.adults === 1 ? "" : "s"}{b.children ? `, ${b.children} child${b.children === 1 ? "" : "ren"}` : ""}</p>
            {b.checkedInAt && <p className="text-gray-600">In: {fmtTime(b.checkedInAt)}</p>}
            {b.checkedOutAt && <p className="text-gray-600">Out: {fmtTime(b.checkedOutAt)}</p>}
          </div>
        </div>

        <table className="w-full my-4">
          <thead>
            <tr className="text-left text-xs uppercase text-gray-500 border-b">
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 font-medium text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={2} className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Room</td>
            </tr>
            <tr className="border-b border-dashed">
              <td className="py-2">
                Room rent ({b.roomType.name}) — {Array.isArray(b.nightRates) ? `${bill.nights} night${bill.nights === 1 ? "" : "s"} (rates vary by date)` : `${inr(Number(b.ratePerNight))} × ${bill.nights}`}
                {b.extraBeds > 0 && <span className="block text-xs text-gray-500">incl. {b.extraBeds} extra bed × {inr(Number(b.extraBedRate))}/night</span>}
                <span className="block text-xs text-gray-500">SAC 996311 · Accommodation services</span>
              </td>
              <td className="py-2 text-right">{inr(bill.roomCharges - bill.mealCharges)}</td>
            </tr>
            {/* Meal plan — room tariff ka hissa (GST room ke saath) */}
            {bill.mealCharges > 0 && isMealPlan(b.mealPlan) && (
              <tr className="border-b border-dashed">
                <td className="py-2">
                  {MEAL_LABEL[b.mealPlan]} — {inr(Number(b.mealRate))} × {b.adults + b.children} guest{b.adults + b.children === 1 ? "" : "s"} × {bill.nights} night{bill.nights === 1 ? "" : "s"}
                  <span className="block text-xs text-gray-500">Part of the room tariff</span>
                </td>
                <td className="py-2 text-right">{inr(bill.mealCharges)}</td>
              </tr>
            )}
            {bill.discount > 0 && (
              <tr className="border-b border-dashed">
                <td className="py-2">Discount</td>
                <td className="py-2 text-right">− {inr(bill.discount)}</td>
              </tr>
            )}
            {bill.roomService > 0 && (
              <tr className="border-b border-dashed">
                <td className="py-2">Service charge @ {bill.servicePercent}%</td>
                <td className="py-2 text-right">{inr(bill.roomService)}</td>
              </tr>
            )}
            {bill.taxAmount > 0 && (
              <>
                <tr>
                  <td className="py-1 text-gray-600">CGST @ {bill.taxPercent / 2}%</td>
                  <td className="py-1 text-right text-gray-600">{inr(half(bill.taxAmount))}</td>
                </tr>
                <tr className="border-b border-dashed">
                  <td className="py-1 text-gray-600">SGST @ {bill.taxPercent / 2}%</td>
                  <td className="py-1 text-right text-gray-600">{inr(bill.taxAmount - half(bill.taxAmount))}</td>
                </tr>
              </>
            )}
            <tr className="font-semibold">
              <td className="py-2">Room total</td>
              <td className="py-2 text-right">{inr(bill.roomTotal)}</td>
            </tr>
            {/* Advanced billing band ho gaya ho tab bhi purani booking ka meal plan wala hissa dikhe */}
            {bill.planCharges > 0 && (
              <>
                <tr className="border-b border-dashed">
                  <td className="py-2">Meal plan — {bill.nights} night{bill.nights === 1 ? "" : "s"}<span className="block text-xs text-gray-500">SAC 996331{bill.planTax > 0 ? ` · GST @ ${bill.planTaxPercent}% ${inr(bill.planTax)}` : ""}</span></td>
                  <td className="py-2 text-right">{inr(bill.planCharges + bill.planService)}</td>
                </tr>
                <tr className="font-semibold">
                  <td className="py-2">Meal plan total</td>
                  <td className="py-2 text-right">{inr(bill.planTotal)}</td>
                </tr>
              </>
            )}
            {b.charges.length > 0 && (
              <tr>
                <td colSpan={2} className="pt-4 text-xs font-semibold uppercase tracking-wide text-gray-500">Room service &amp; extras</td>
              </tr>
            )}
            {b.charges.map((c) => (
              <tr key={c.id} className="border-b border-dashed">
                <td className="py-2">{c.description}</td>
                <td className="py-2 text-right">{inr(Number(c.amount))}</td>
              </tr>
            ))}
            {/* Extras pe service charge + GST — owner ki setting; GST andar ho toh sirf dikhao, jodo nahi */}
            {bill.extrasService > 0 && (
              <tr className="border-b border-dashed">
                <td className="py-2">Service charge @ {bill.servicePercent}%</td>
                <td className="py-2 text-right">{inr(bill.extrasService)}</td>
              </tr>
            )}
            {xt.inside > 0 && (
              <tr className="border-b border-dashed">
                {/* Rakam upar ki lines mein pehle se — total mein dobara nahi */}
                <td colSpan={2} className="py-1 text-gray-600">Above amounts include GST {ownRates ? "as per item" : `@ ${bill.extrasTaxPercent}%`} ({inr(xt.inside)}: CGST {inr(half(xt.inside))} + SGST {inr(xt.inside - half(xt.inside))})</td>
              </tr>
            )}
            {xt.added > 0 && (
              <>
                <tr>
                  <td className="py-1 text-gray-600">CGST{ownRates ? " (as per item)" : ` @ ${bill.extrasTaxPercent / 2}%`}</td>
                  <td className="py-1 text-right text-gray-600">{inr(half(xt.added))}</td>
                </tr>
                <tr className="border-b border-dashed">
                  <td className="py-1 text-gray-600">SGST{ownRates ? " (as per item)" : ` @ ${bill.extrasTaxPercent / 2}%`}</td>
                  <td className="py-1 text-right text-gray-600">{inr(xt.added - half(xt.added))}</td>
                </tr>
              </>
            )}
            {b.charges.length > 0 && (
              <tr className="font-semibold">
                <td className="py-2">Services total</td>
                <td className="py-2 text-right">{inr(bill.extrasTotal)}</td>
              </tr>
            )}
          </tbody>
          <tfoot className="border-t-2 border-gray-900">
            <tr className="font-bold text-base">
              <td className="pt-3">Total</td>
              <td className="pt-3 text-right">{inr(bill.total)}</td>
            </tr>
          </tfoot>
        </table>

        {b.payments.length > 0 && (
          <div className="border-t pt-3">
            <p className="text-xs uppercase text-gray-500 mb-1">Payments received</p>
            {b.payments.map((p) => (
              <div key={p.id} className="flex justify-between py-0.5">
                <span>{p.note || (Number(p.amount) < 0 ? "Refund" : "Payment")} · {p.method} · {fmtDay(p.createdAt)}</span>
                <span>{inr(Number(p.amount))}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-between font-semibold border-t mt-3 pt-3">
          <span>{bill.due > 0.5 ? "Balance due" : "Balance"}</span>
          <span>{inr(Math.max(0, bill.due))}</span>
        </div>

        {upi && (
          <div className="mt-5 flex items-center gap-4 border rounded-xl p-3 break-inside-avoid">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={upi.qr} alt="UPI QR code" className="w-28 h-28" />
            <div>
              <p className="font-semibold">Scan to pay {inr(bill.due)} by UPI</p>
              <p className="text-gray-600">{upi.payeeName} · {upi.upiId}</p>
              <p className="text-xs text-gray-500">GPay, PhonePe, Paytm or any UPI app</p>
            </div>
          </div>
        )}

        <p className="text-center text-gray-500 mt-8">Thank you for staying with us!</p>
        <PrintButton />
      </div>
    </div>
  );
}
