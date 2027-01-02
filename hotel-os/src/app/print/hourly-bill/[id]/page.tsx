import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/api";
import { db } from "@/lib/db";
import { half } from "@/lib/hotel/tax";
import { durLabel, hoursLabel, istTime } from "@/lib/hotel/hourly-calc";
import { PrintButton } from "@/app/print/bill/[id]/print-button";

const ID_LABEL: Record<string, string> = { AADHAAR: "Aadhaar", DL: "Driving licence", PASSPORT: "Passport", VOTER: "Voter ID", OTHER: "ID" };
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDay = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// Ghante wale stay ka bill (A4 / phone pe PDF) — check-out ke baad final, pehle "Proforma".
// "1 night" ya agle din ki date nahi — asli aane / jaane ka samay aur ghante.
export default async function HourlyBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAuth("bills");
  if (auth.error) {
    if (auth.error.status === 401) redirect("/login");
    return <p className="p-6 text-center text-red-600">You do not have permission to view this bill.</p>;
  }
  const s = await db.hourlyStay.findFirst({ where: { id, restaurantId: auth.ctx.restaurantId }, include: { payments: { orderBy: { createdAt: "asc" } } } });
  if (!s) return <p className="p-6 text-center text-gray-500">Bill not found.</p>;

  const [hotel, outlet, guest, room, type] = await Promise.all([
    db.restaurant.findUnique({ where: { id: s.restaurantId }, select: { name: true, logo: true, address: true, city: true, phone: true, gstNumber: true } }),
    db.outlet.findUnique({ where: { id: s.outletId }, select: { address: true, city: true, phone: true } }),
    db.guest.findUnique({ where: { id: s.guestId } }),
    db.room.findUnique({ where: { id: s.roomId }, select: { number: true } }),
    db.roomType.findUnique({ where: { id: s.roomTypeId }, select: { name: true } }),
  ]);
  if (!hotel) return null;

  const final = s.status === "CHECKED_OUT" && s.total != null;
  const rent = Number(s.roomCharges ?? s.rate);
  const discount = Number(s.discount);
  const service = Number(s.serviceCharge ?? 0);
  const taxAmount = Number(s.taxAmount ?? 0);
  const taxPercent = Number(s.taxPercent ?? 0);
  const total = final ? Number(s.total) : rent;
  const paid = s.payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const due = Math.round((total - paid) * 100) / 100;
  const from = s.checkedInAt ?? s.startAt;
  const to = s.checkedOutAt;

  const address = [outlet?.address || hotel.address, outlet?.city || hotel.city].filter(Boolean).join(", ");
  const phone = outlet?.phone || hotel.phone;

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
            <p className="text-lg font-bold">{final ? (taxAmount > 0 ? "TAX INVOICE" : "BILL") : "PROFORMA"}</p>
            {s.billNumber && <p>No. {s.billNumber}</p>}
            <p className="text-gray-600">{s.stayNumber}</p>
            <p className="text-gray-600">{fmtDay(s.checkedOutAt ?? new Date())}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-4 border-b">
          <div>
            <p className="text-xs uppercase text-gray-500 mb-1">Guest</p>
            <p className="font-semibold">{guest?.name}</p>
            <p>{guest?.phone}</p>
            {guest?.address && <p className="text-gray-600">{guest.address}</p>}
            {guest?.idNumber && <p className="text-gray-600">{ID_LABEL[guest.idType ?? "OTHER"] ?? "ID"}: {guest.idNumber}</p>}
          </div>
          <div>
            <p className="text-xs uppercase text-gray-500 mb-1">Short stay (hourly)</p>
            <p>Room {room?.number} · {type?.name}</p>
            <p>{fmtDay(s.startAt)} · booked {istTime(s.startAt)} – {istTime(s.endAt)} ({hoursLabel(s.hours)})</p>
            <p className="text-gray-600">{s.adults} adult{s.adults === 1 ? "" : "s"}{s.children ? `, ${s.children} child${s.children === 1 ? "" : "ren"}` : ""}</p>
            {s.checkedInAt && <p className="text-gray-600">In: {istTime(s.checkedInAt)}</p>}
            {to && <p className="text-gray-600">Out: {istTime(to)} · stayed {durLabel((to.getTime() - from.getTime()) / 60_000)}</p>}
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
            <tr className="border-b border-dashed">
              <td className="py-2">
                Room rent ({type?.name}) — {s.rateLabel ?? `${hoursLabel(s.hours)} rate`}
                <span className="block text-xs text-gray-500">SAC 996311 · Accommodation services</span>
              </td>
              <td className="py-2 text-right">{inr(rent)}</td>
            </tr>
            {discount > 0 && (
              <tr className="border-b border-dashed">
                <td className="py-2">Discount</td>
                <td className="py-2 text-right">− {inr(discount)}</td>
              </tr>
            )}
            {service > 0 && (
              <tr className="border-b border-dashed">
                <td className="py-2">Service charge @ {Number(s.servicePercent ?? 0)}%</td>
                <td className="py-2 text-right">{inr(service)}</td>
              </tr>
            )}
            {taxAmount > 0 && (
              <>
                <tr>
                  <td className="py-1 text-gray-600">CGST @ {taxPercent / 2}%</td>
                  <td className="py-1 text-right text-gray-600">{inr(half(taxAmount))}</td>
                </tr>
                <tr className="border-b border-dashed">
                  <td className="py-1 text-gray-600">SGST @ {taxPercent / 2}%</td>
                  <td className="py-1 text-right text-gray-600">{inr(taxAmount - half(taxAmount))}</td>
                </tr>
              </>
            )}
          </tbody>
          <tfoot className="border-t-2 border-gray-900">
            <tr className="font-bold text-base">
              <td className="pt-3">Total</td>
              <td className="pt-3 text-right">{inr(total)}</td>
            </tr>
          </tfoot>
        </table>
        {!final && <p className="text-xs text-gray-500 -mt-2 mb-3">GST is added at check-out.</p>}

        {s.payments.length > 0 && (
          <div className="border-t pt-3">
            <p className="text-xs uppercase text-gray-500 mb-1">Payments received</p>
            {s.payments.map((p) => (
              <div key={p.id} className="flex justify-between py-0.5">
                <span>{p.note || "Payment"} · {p.method} · {fmtDay(p.createdAt)}</span>
                <span>{inr(Number(p.amount))}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-between font-semibold border-t mt-3 pt-3">
          <span>{due > 0.5 ? "Balance due" : "Balance"}</span>
          <span>{inr(Math.max(0, due))}</span>
        </div>

        <p className="text-center text-gray-500 mt-8">Thank you for staying with us!</p>
        <PrintButton />
      </div>
    </div>
  );
}
