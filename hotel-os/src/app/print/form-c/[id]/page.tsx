import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import { PrintButton } from "@/app/print/bill/[id]/print-button";

// Form C (videshi guest) — saari details ek page pe, taaki indianfrro.gov.in pe aasani se bhar sakein / print rakh sakein
type Foreign = {
  nationality?: string;
  passportNo?: string;
  passportIssue?: string;
  passportExpiry?: string;
  visaNo?: string;
  visaType?: string;
  visaExpiry?: string;
  arrivedInIndia?: string;
  arrivedFrom?: string;
  nextDestination?: string;
  purpose?: string;
};

const fmt = (d: Date | null) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "—");

export default async function FormCPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Form-C mein guest ki ID details — // API jaisi poori jaanch: login abhi bhi sahi (password badla toh purana band), staff active, role, plan
  let auth = await requireAuth("frontdesk");
  if (auth.error?.status === 403) auth = await requireAuth("reports");
  if (auth.error) {
    if (auth.error.status === 401) redirect("/login");
    return <p className="p-6 text-center text-red-600">You do not have permission to view this.</p>;
  }
  const session = { userId: auth.ctx.userId, restaurantId: auth.ctx.restaurantId };

  const b = await db.booking.findFirst({
    where: { id, restaurantId: session.restaurantId },
    include: { guest: true, room: { select: { number: true } }, outlet: { select: { name: true, address: true, city: true, phone: true } } },
  });
  if (!b) return <p className="p-6 text-center text-gray-500">Booking not found.</p>;
  const hotel = await db.restaurant.findUnique({ where: { id: session.restaurantId }, select: { name: true, address: true, city: true, phone: true } });
  const f = (b.guest.foreignInfo ?? {}) as Foreign;

  const rows: [string, string][] = [
    ["Guest name", b.guest.name],
    ["Nationality", f.nationality || "—"],
    ["Passport number", f.passportNo || "—"],
    ["Passport issue date", f.passportIssue || "—"],
    ["Passport expiry date", f.passportExpiry || "—"],
    ["Visa number", f.visaNo || "—"],
    ["Visa type", f.visaType || "—"],
    ["Visa expiry date", f.visaExpiry || "—"],
    ["Arrived in India on", f.arrivedInIndia || "—"],
    ["Arrived from (city, country)", f.arrivedFrom || "—"],
    ["Next destination", f.nextDestination || "—"],
    ["Purpose of visit", f.purpose || "—"],
    ["Address / contact", [b.guest.address, b.guest.phone, b.guest.email].filter(Boolean).join(" · ")],
    ["Arrival at hotel", fmt(b.checkedInAt)],
    ["Departure from hotel", b.checkedOutAt ? fmt(b.checkedOutAt) : `Expected ${b.checkOut.toISOString().slice(0, 10)}`],
    ["Room", b.room.number],
    ["Booking", b.bookingNumber],
  ];

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-6 print:py-0 px-3">
      <style>{`@media print { @page { size: A4; margin: 12mm } }`}</style>
      <div className="mx-auto max-w-2xl bg-white rounded-xl print:rounded-none shadow print:shadow-none p-6 sm:p-8 text-sm text-gray-900">
        <p className="text-xl font-bold">Form C — Foreign guest details</p>
        <p className="text-gray-600">{hotel?.name} · {[b.outlet.address || hotel?.address, b.outlet.city || hotel?.city].filter(Boolean).join(", ")} · {b.outlet.phone || hotel?.phone}</p>
        <table className="w-full mt-4 border-collapse">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k} className="border-b">
                <td className="py-2 pr-4 text-gray-500 w-1/2">{k}</td>
                <td className="py-2 font-medium">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-gray-500 mt-4">Submit within 24 hours of arrival at indianfrro.gov.in → Form C. Keep this page with your records.</p>
        <PrintButton />
      </div>
    </div>
  );
}
