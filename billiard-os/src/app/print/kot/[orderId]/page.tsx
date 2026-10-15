import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canAccess } from "@/lib/permissions";
import { PrintControls } from "./print-controls";
import { placeLabel } from "@/lib/place-label";

type KotItem = { name: string; variant: string | null; qty: number; addons: string[]; instruction: string | null; parts?: string | null };

// Kitchen Order Ticket — thermal printer (80mm / 58mm). Emoji nahi (ESC/POS printer pe kachra chhapta hai)
export default async function PrintKotPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ w?: string; auto?: string }>;
}) {
  const { orderId } = await params;
  const { w, auto } = await searchParams;
  const width = w === "58" ? "58mm" : "80mm";

  const session = await getSession();
  if (!session.userId || !session.restaurantId) redirect("/login");
  const membership = await db.restaurantUser.findUnique({
    where: { userId_restaurantId: { userId: session.userId, restaurantId: session.restaurantId } },
  });
  if (!membership?.isActive || !canAccess(membership.role, "orders")) {
    return <p className="p-6 text-center text-red-600">You do not have permission to print KOTs.</p>;
  }

  const order = await db.order.findFirst({
    where: { id: orderId, restaurantId: session.restaurantId },
    include: { kot: true, session: { select: { customer: { select: { name: true } } } } },
  });
  if (!order?.kot) {
    return <p className="p-6 text-center text-gray-500">No KOT for this order yet (online payment may be pending).</p>;
  }

  const kot = order.kot;
  const items = kot.items as KotItem[];
  const time = kot.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short", dateStyle: "short" });
  const otherW = width === "80mm" ? "58" : "80";

  return (
    <div className="bg-white min-h-screen">
      <style>{`@media print { .no-print { display: none } @page { size: ${width} auto; margin: 3mm } }`}</style>
      <div className="mx-auto p-3 font-mono text-[13px] leading-snug text-black" style={{ maxWidth: width }}>
        <p className="text-center font-bold text-base">KOT #{kot.kotNumber}</p>
        <div className="flex justify-between font-bold text-lg mt-1">
          <span>{placeLabel(kot.tableLabel)}</span>
          <span>Ord #{order.orderNumber}</span>
        </div>
        <p>{time}{order.roundNumber > 1 ? ` · Round ${order.roundNumber}` : ""}</p>
        {order.session.customer?.name && <p>For: {order.session.customer.name}</p>}
        <div className="border-t border-dashed border-black my-1" />

        {items.map((item, i) => (
          <div key={i} className="mb-1">
            <p className="font-bold text-[15px]">
              {item.qty} x {item.name}
              {item.variant ? ` (${item.variant})` : ""}
            </p>
            {item.parts && <p className="pl-3">= {item.parts}</p>}
            {item.addons.length > 0 && <p className="pl-3">+ {item.addons.join(", ")}</p>}
            {item.instruction && <p className="pl-3">* {item.instruction}</p>}
          </div>
        ))}

        {kot.instructions && (
          <>
            <div className="border-t border-dashed border-black my-1" />
            <p className="font-bold">NOTE: {kot.instructions}</p>
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <p className="text-center">Items: {items.reduce((a, it) => a + it.qty, 0)}</p>

        <PrintControls
          autoPrint={auto !== "0"}
          widthToggleHref={`/billiard/print/kot/${orderId}?w=${otherW}&auto=0`}
          otherWidth={`${otherW}mm`}
        />
      </div>
    </div>
  );
}
