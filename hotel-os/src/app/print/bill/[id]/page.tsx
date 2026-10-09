import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getMembership } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { BillView } from "./bill-view";

// Hotel bill (A4 / phone pe PDF) — check-out ke baad final, pehle "Proforma"
export default async function HotelBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session.userId || !session.restaurantId) redirect("/login");

  const membership = await getMembership(session.userId, session.restaurantId);
  if (!membership?.isActive || !canAccess(membership.role, "frontdesk")) {
    return <p className="p-6 text-center text-red-600">You do not have permission to view this bill.</p>;
  }
  return <BillView where={{ id, restaurantId: session.restaurantId }} />;
}
