import { BillView } from "@/app/print/bill/[id]/bill-view";
import { FeedbackCard } from "@/components/FeedbackCard";
import { db } from "@/lib/db";

// Guest ka bill link (WhatsApp pe bheja) — bina login. Token hi pehchaan; ID number nahi dikhta
export default async function GuestBillPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return <p className="p-6 text-center text-gray-500">This bill link is not valid.</p>;
  const b = await db.booking.findUnique({ where: { publicToken: token }, select: { status: true, outlet: { select: { restaurant: { select: { name: true } } } } } });
  return (
    <>
      <BillView where={{ publicToken: token }} showGuestId={false} />
      {/* Check-out ke baad — stay ki rating (achhi → Google, buri → sirf owner) */}
      {b?.status === "CHECKED_OUT" && (
        <div className="max-w-md mx-auto px-4 pb-8 print:hidden">
          <FeedbackCard endpoint="/hotel/api/public/feedback" token={token} placeName={b.outlet.restaurant.name} />
        </div>
      )}
    </>
  );
}
