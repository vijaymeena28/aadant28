import type { Metadata } from "next";
import { db } from "@/lib/db";
import { FeedbackCard } from "@/components/FeedbackCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your feedback", robots: { index: false, follow: false } };

// Check-out ke baad WhatsApp pe bheja feedback link — bina login, booking ka publicToken
export default async function StayFeedbackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = /^[A-Za-z0-9_-]{16,40}$/.test(token)
    ? await db.booking.findUnique({ where: { publicToken: token }, select: { guest: { select: { name: true } }, outlet: { select: { restaurant: { select: { name: true, logo: true } } } } } })
    : null;
  if (!b) return <p className="p-6 text-center text-gray-500">This link is not valid.</p>;
  const hotel = b.outlet.restaurant;

  return (
    <main className="min-h-screen bg-[#F6FAFF] py-10 px-4">
      <div className="max-w-md mx-auto">
        <div className="text-center mb-4">
          {hotel.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hotel.logo} alt="" className="w-16 h-16 rounded-full object-cover mx-auto mb-2" />
          )}
          <h1 className="text-xl font-bold text-gray-900">{hotel.name}</h1>
          <p className="text-sm text-gray-500">Thank you for staying with us, {b.guest.name.split(" ")[0]}.</p>
        </div>
        <FeedbackCard endpoint="/hotel/api/public/feedback" token={token} placeName={hotel.name} />
      </div>
    </main>
  );
}
