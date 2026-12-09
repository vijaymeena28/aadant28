import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/api";
import { BillView } from "./bill-view";

// Hotel bill (A4 / phone pe PDF) — check-out ke baad final, pehle "Proforma"
export default async function HotelBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // API jaisi poori jaanch: login abhi bhi sahi (password badla toh purana band), staff active, role, plan
  const auth = await requireAuth("frontdesk");
  if (auth.error) {
    if (auth.error.status === 401) redirect("/login");
    return <p className="p-6 text-center text-red-600">You do not have permission to view this bill.</p>;
  }
  const session = { userId: auth.ctx.userId, restaurantId: auth.ctx.restaurantId };
  return <BillView where={{ id, restaurantId: session.restaurantId }} />;
}
