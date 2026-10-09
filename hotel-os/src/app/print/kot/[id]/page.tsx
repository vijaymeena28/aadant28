import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getMembership } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import type { ServiceLine } from "@/lib/hotel/services";
import { PrintControls } from "./print-controls";

// Room service ka KOT — kitchen ke thermal printer (80mm / 58mm) ke liye. Emoji nahi (ESC/POS printer pe kachra chhapta hai)
export default async function RoomKotPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ w?: string; auto?: string }>;
}) {
  const { id } = await params;
  const { w, auto } = await searchParams;
  const width = w === "58" ? "58mm" : "80mm";

  const session = await getSession();
  if (!session.userId || !session.restaurantId) redirect("/login");
  const membership = await getMembership(session.userId, session.restaurantId);
  if (!membership?.isActive || !canAccess(membership.role, "housekeeping")) {
    return <p className="p-6 text-center text-red-600">You do not have permission to print this.</p>;
  }

  const r = await db.serviceRequest.findFirst({ where: { id, restaurantId: session.restaurantId, kind: "ORDER" } });
  if (!r) return <p className="p-6 text-center text-gray-500">Order not found.</p>;
  const [room, booking] = await Promise.all([
    db.room.findUnique({ where: { id: r.roomId }, select: { number: true } }),
    db.booking.findUnique({ where: { id: r.bookingId }, select: { bookingNumber: true, guest: { select: { name: true } } } }),
  ]);
  const lines = (r.items as ServiceLine[] | null) ?? [];
  const time = r.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short", dateStyle: "short" });
  const otherW = width === "80mm" ? "58" : "80";

  return (
    <div className="bg-white min-h-screen">
      <style>{`@media print { .no-print { display: none } @page { size: ${width} auto; margin: 3mm } }`}</style>
      <div className="mx-auto p-3 font-mono text-[13px] leading-snug text-black" style={{ maxWidth: width }}>
        <p className="text-center font-bold text-base">ROOM SERVICE KOT</p>
        <p className="text-center font-bold text-2xl mt-1">ROOM {room?.number ?? ""}</p>
        <p>{time}</p>
        {booking && <p>{booking.bookingNumber} · {booking.guest.name}</p>}
        <div className="border-t border-dashed border-black my-1" />
        {lines.map((l, i) => (
          <div key={i} className="mb-1">
            <p className="font-bold text-[15px]">{l.qty} x {l.name}</p>
            {l.variant && <p className="pl-4">- {l.variant}</p>}
            {(l.addons ?? []).map((a) => <p key={a} className="pl-4">+ {a}</p>)}
          </div>
        ))}
        {r.message && (
          <>
            <div className="border-t border-dashed border-black my-1" />
            <p className="font-bold">NOTE: {r.message}</p>
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <p className="text-center">Add to room bill</p>
        <PrintControls autoPrint={auto === "1"} widthToggleHref={`/hotel/print/kot/${id}?w=${otherW}`} otherWidth={`${otherW}mm`} />
      </div>
    </div>
  );
}
