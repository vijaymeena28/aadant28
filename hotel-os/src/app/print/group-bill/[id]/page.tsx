import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import { dateKey, nightsBetween } from "@/lib/hotel";
import { TAX_SELECT, readBreakup, readTax } from "@/lib/hotel/tax";
import { computeBill, finalBill } from "@/lib/hotel";
import { invoiceLines, sacRows, type SacRow } from "@/lib/hotel/invoice";
import { LedgerInvoice } from "@/app/print/bill/ledger-invoice";
import { PrintButton } from "@/app/print/bill/[id]/print-button";

// Group GST bill — company ke naam (GSTIN ke saath), har room ki line, ek total
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function GroupBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // API jaisi poori jaanch: login abhi bhi sahi (password badla toh purana band), staff active, role, plan
  const auth = await requireAuth("bills");
  if (auth.error) {
    if (auth.error.status === 401) redirect("/login");
    return <p className="p-6 text-center text-red-600">You do not have permission to view this bill.</p>;
  }
  const session = { userId: auth.ctx.userId, restaurantId: auth.ctx.restaurantId };

  const g = await db.bookingGroup.findFirst({ where: { id, restaurantId: session.restaurantId } });
  if (!g) return <p className="p-6 text-center text-gray-500">Group not found.</p>;
  const [hotel, outlet, bookings] = await Promise.all([
    db.restaurant.findUnique({ where: { id: session.restaurantId }, select: { name: true, logo: true, address: true, city: true, phone: true, email: true, gstNumber: true, ...TAX_SELECT } }),
    db.outlet.findUnique({ where: { id: g.outletId }, select: { address: true, city: true, phone: true } }),
    db.booking.findMany({
      where: { groupId: g.id, status: "CHECKED_OUT" },
      include: { room: { select: { number: true } }, roomType: { select: { name: true } }, guest: { select: { name: true } }, charges: { orderBy: { createdAt: "asc" } }, payments: { orderBy: { createdAt: "asc" } } },
    }),
  ]);
  bookings.sort((a, b) => a.room.number.localeCompare(b.room.number, undefined, { numeric: true }));

  let taxable = 0;
  let tax = 0;
  let extras = 0;
  let total = 0;
  let paid = 0;
  const lines = bookings.map((b) => {
    // Service charge room ke taxable mein, GST = room + extras, extras GST ke bina
    const br = readBreakup(b.taxBreakup, Number(b.extraCharges ?? 0));
    const t = Number(b.roomCharges ?? 0) - Number(b.discount) + br.roomService;
    const x = Number(b.taxAmount ?? 0) + br.extrasTax;
    const e = br.extrasBase + br.extrasService;
    const tt = Number(b.total ?? 0);
    const p = b.payments.reduce((s, q) => s + Number(q.amount), 0);
    taxable += t;
    tax += x;
    extras += e;
    total += tt;
    paid += p;
    return { b, t, x, e, tt };
  });
  const due = Math.round((total - paid) * 100) / 100;

  // Advanced billing — sab judi hui rooms ka ek invoice: har room ki lines, ek SAC summary
  const taxSettings = readTax(hotel);
  if (hotel && taxSettings.advanced) {
    const rows = new Map<string, SacRow>();
    const byMethod = new Map<string, number>();
    let gst = 0;
    const all = bookings.flatMap((b) => {
      const bill = finalBill(computeBill(b, taxSettings), b);
      gst += bill.taxAmount + bill.planTax + bill.extrasTax;
      for (const p of b.payments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + Number(p.amount));
      return invoiceLines(b, bill, b.room.number, rows);
    });
    const first = bookings.reduce<Date | null>((m, b) => (!m || b.checkIn < m ? b.checkIn : m), null);
    const last = bookings.reduce<Date | null>((m, b) => (!m || b.checkOut > m ? b.checkOut : m), null);
    const nights = bookings.reduce((s, b) => s + nightsBetween(b.checkIn, b.checkOut), 0);
    return (
      <LedgerInvoice
        hotel={{ name: hotel.name, logo: hotel.logo, address: [outlet?.address || hotel.address, outlet?.city || hotel.city].filter(Boolean).join(", "), phone: outlet?.phone || hotel.phone, email: hotel.email, gstNumber: hotel.gstNumber }}
        title={gst > 0 ? "Tax Invoice" : "Bill"}
        left={[
          { label: "Guest", value: g.contactName },
          { label: "Mobile", value: g.contactPhone },
          ...(g.companyName ? [{ label: "Company", value: g.companyName }] : []),
          ...(g.companyGstin ? [{ label: "Company GSTIN", value: g.companyGstin }] : []),
          ...(g.companyAddress ? [{ label: "Company address", value: g.companyAddress }] : []),
          { label: "Group", value: g.name },
          { label: "Linked rooms", value: bookings.map((b) => b.room.number).join(", ") },
        ]}
        right={[
          { label: "Invoice no", value: g.billNumber ?? "-" },
          { label: "Invoice date", value: new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" }) },
          { label: "Arrival", value: first ? dateKey(first) : "-" },
          { label: "Departure", value: last ? dateKey(last) : "-" },
          { label: "Rooms", value: String(bookings.length) },
          { label: "Room nights", value: String(nights) },
          { label: "Group no", value: g.groupNumber },
        ]}
        lines={all}
        sac={sacRows(rows)}
        total={Math.round(total * 100) / 100}
        paid={Math.round(paid * 100) / 100}
        settlement={Array.from(byMethod, ([method, amount]) => ({ method, amount }))}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-6 print:py-0 px-3">
      <style>{`@media print { @page { size: A4; margin: 12mm } }`}</style>
      <div className="mx-auto max-w-3xl bg-white rounded-xl print:rounded-none shadow print:shadow-none p-6 sm:p-8 text-sm text-gray-900">
        {hotel?.logo && (
          // Logo upar beech mein, bada — har hotel ka apna
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hotel.logo} alt="" className="h-20 max-w-[220px] object-contain mx-auto mb-3" />
        )}
        <div className="flex items-start justify-between gap-4 border-b pb-4">
          <div>
            <p className="text-xl font-bold">{hotel?.name}</p>
            <p className="text-gray-600">{[outlet?.address || hotel?.address, outlet?.city || hotel?.city].filter(Boolean).join(", ")}</p>
            {(outlet?.phone || hotel?.phone) && <p className="text-gray-600">Phone: {outlet?.phone || hotel?.phone}</p>}
            {hotel?.gstNumber && <p className="text-gray-600">GSTIN: {hotel.gstNumber}</p>}
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">{tax > 0 ? "TAX INVOICE" : "BILL"}</p>
            {g.billNumber && <p>No. {g.billNumber}</p>}
            <p className="text-gray-600">{g.groupNumber}</p>
            <p className="text-gray-600">{new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}</p>
          </div>
        </div>

        <div className="py-4 border-b">
          <p className="text-xs uppercase text-gray-500 mb-1">Billed to</p>
          <p className="font-semibold">{g.companyName || g.contactName}</p>
          {g.companyGstin && <p>GSTIN: {g.companyGstin}</p>}
          {g.companyAddress && <p className="text-gray-600">{g.companyAddress}</p>}
          <p className="text-gray-600">Contact: {g.contactName} · {g.contactPhone}</p>
          <p className="text-gray-600">Group: {g.name}</p>
        </div>

        <table className="w-full my-4">
          <thead>
            <tr className="text-left text-xs uppercase text-gray-500 border-b">
              <th className="py-2 font-medium">Room</th>
              <th className="py-2 font-medium">Stay</th>
              <th className="py-2 font-medium text-right">Taxable</th>
              <th className="py-2 font-medium text-right">GST</th>
              <th className="py-2 font-medium text-right">Extras</th>
              <th className="py-2 font-medium text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(({ b, t, x, e, tt }) => (
              <tr key={b.id} className="border-b border-dashed">
                <td className="py-2">{b.room.number} <span className="text-xs text-gray-500">{b.roomType.name}</span></td>
                <td className="py-2">{dateKey(b.checkIn)} → {dateKey(b.checkOut)} ({nightsBetween(b.checkIn, b.checkOut)}N)</td>
                <td className="py-2 text-right">{inr(t)}</td>
                <td className="py-2 text-right">{inr(x)}{b.taxPercent ? <span className="block text-[11px] text-gray-500">{Number(b.taxPercent)}%</span> : null}</td>
                <td className="py-2 text-right">{inr(e)}</td>
                <td className="py-2 text-right">{inr(tt)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="pt-3" colSpan={2}>Room value (SAC 996311)</td>
              <td className="pt-3 text-right">{inr(taxable)}</td>
              <td className="pt-3 text-right">{inr(tax)}</td>
              <td className="pt-3 text-right">{inr(extras)}</td>
              <td className="pt-3 text-right text-base">{inr(total)}</td>
            </tr>
          </tfoot>
        </table>
        {tax > 0 && <p className="text-gray-600">GST {inr(tax)} = CGST {inr(tax / 2)} + SGST {inr(tax / 2)}</p>}
        <div className="flex justify-between border-t mt-3 pt-3"><span>Paid</span><span>{inr(paid)}</span></div>
        <div className="flex justify-between font-bold text-base"><span>Balance due</span><span>{inr(Math.max(0, due))}</span></div>
        <p className="text-center text-gray-500 mt-8">Thank you for staying with us!</p>
        <PrintButton />
      </div>
    </div>
  );
}
