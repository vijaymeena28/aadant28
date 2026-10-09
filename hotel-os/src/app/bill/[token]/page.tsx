import { BillView } from "@/app/print/bill/[id]/bill-view";

// Guest ka bill link (WhatsApp pe bheja) — bina login. Token hi pehchaan; ID number nahi dikhta
export default async function GuestBillPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return <p className="p-6 text-center text-gray-500">This bill link is not valid.</p>;
  return <BillView where={{ publicToken: token }} showGuestId={false} />;
}
