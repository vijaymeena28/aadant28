import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canAccess } from "@/lib/permissions";
import { PrintControls } from "./print-controls";
import { placeLabel } from "@/lib/place-label";
import { kotByStation } from "@/lib/kitchen-stations";

type KotItem = { name: string; variant: string | null; qty: number; addons: string[]; instruction: string | null; parts?: string | null; station?: string | null };

// Kitchen Order Ticket — thermal printer (80mm / 58mm). Emoji nahi (ESC/POS printer pe kachra chhapta hai)
export default async function PrintKotPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ w?: string; auto?: string; station?: string }>;
}) {
  const { orderId } = await params;
  // ?station=Bar — sirf us station ki parchi ("-" = main kitchen); na ho toh har station ki alag parchi
  const { w, auto, station } = await searchParams;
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
  const allItems = kot.items as KotItem[];
  const wanted = station === undefined ? undefined : station === "-" ? "" : station;
  const groups = kotByStation(allItems).filter(([s]) => wanted === undefined || s === wanted);
  // Ek hi station (ya station bane hi nahi) — purani jaisi ek parchi, bina station ke naam
  const slips = groups.length <= 1 && !groups[0]?.[0] ? [{ station: "", items: groups[0]?.[1] ?? allItems }] : groups.map(([s, items]) => ({ station: s || "Kitchen", items }));
  const time = kot.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short", dateStyle: "short" });
  const otherW = width === "80mm" ? "58" : "80";

  return (
    <div className="bg-white min-h-screen">
      <style>{`@media print { .no-print { display: none } @page { size: ${width} auto; margin: 3mm } }`}</style>
      <div className="mx-auto p-3 font-mono text-[13px] leading-snug text-black" style={{ maxWidth: width }}>
        {/* Har station ki alag parchi — print mein beech mein page kat-ta hai */}
        {slips.map((slip, n) => (
          <div key={slip.station || "main"} style={n > 0 ? { breakBefore: "page" } : undefined} className={n > 0 ? "mt-6 pt-4 border-t-2 border-black print:mt-0 print:pt-0 print:border-0" : ""}>
            {slip.station && <p className="text-center font-bold text-xl">{slip.station.toUpperCase()}</p>}
            <p className="text-center font-bold text-base">KOT #{kot.kotNumber}</p>
            <div className="flex justify-between font-bold text-lg mt-1">
              <span>{placeLabel(kot.tableLabel)}</span>
              <span>Ord #{order.orderNumber}</span>
            </div>
            <p>{time}{order.roundNumber > 1 ? ` · Round ${order.roundNumber}` : ""}</p>
            {order.session.customer?.name && <p>For: {order.session.customer.name}</p>}
            <div className="border-t border-dashed border-black my-1" />

            {slip.items.map((item, i) => (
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
            <p className="text-center">Items: {slip.items.reduce((a, it) => a + it.qty, 0)}</p>
          </div>
        ))}

        <PrintControls
          autoPrint={auto !== "0"}
          widthToggleHref={`/print/kot/${orderId}?w=${otherW}&auto=0${station !== undefined ? `&station=${encodeURIComponent(station)}` : ""}`}
          otherWidth={`${otherW}mm`}
        />
      </div>
    </div>
  );
}
