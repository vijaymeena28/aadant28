import { notFound, redirect } from "next/navigation";
import { requireAuth } from "@/lib/api";
import { db } from "@/lib/db";
import { dateKey, num } from "@/lib/gym";
import { fmtDate, fmtTime, inr } from "@/lib/gym-shared";
import { PrintButton } from "./print-button";

// Payment ki receipt — chhapo ya PDF save karo. ?latest=1 → id member ka hai, uski aakhri receipt
export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ latest?: string }> }) {
  // Receipt pe member ka naam, phone, paisa — API jaisi poori jaanch: membership, role (billing), branch, password badla
  const auth = await requireAuth("billing");
  if (auth.error) return auth.error.status === 401 ? redirect("/login") : notFound();
  const { ctx } = auth;
  const { id } = await params;
  const { latest } = await searchParams;

  const p = latest
    ? await db.gymPayment.findFirst({ where: { memberId: id, restaurantId: ctx.restaurantId, outletId: ctx.outletId, status: "PAID" }, orderBy: { createdAt: "desc" } })
    : await db.gymPayment.findFirst({ where: { id, restaurantId: ctx.restaurantId, outletId: ctx.outletId } });
  if (!p) notFound();

  const [gym, member, ms, product] = await Promise.all([
    db.restaurant.findUnique({ where: { id: p.restaurantId }, select: { name: true, logo: true, address: true, city: true, phone: true, gstNumber: true } }),
    p.memberId ? db.gymMember.findUnique({ where: { id: p.memberId }, select: { name: true, memberNo: true, phone: true } }) : null,
    p.membershipId ? db.gymMembership.findUnique({ where: { id: p.membershipId } }) : null,
    p.productId ? db.gymProduct.findUnique({ where: { id: p.productId }, select: { name: true } }) : null,
  ]);
  const due = ms ? Math.max(0, num(ms.total) - num(ms.paid)) : 0;
  const what = p.kind === "PRODUCT" ? `${product?.name ?? "Product"}${p.qty && p.qty > 1 ? ` × ${p.qty}` : ""}` : ms ? `${ms.planName} (${fmtDate(dateKey(ms.startDate))} – ${fmtDate(dateKey(ms.endDate))})` : p.note || "Payment";

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-6 print:py-0">
      <div className="max-w-sm mx-auto bg-white p-6 shadow print:shadow-none text-sm text-gray-900">
        <div className="text-center border-b pb-3 mb-3">
          {gym?.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={gym.logo} alt="" className="h-16 max-w-[160px] object-contain mx-auto mb-2" />
          )}
          <p className="text-lg font-extrabold">{gym?.name}</p>
          {(gym?.address || gym?.city) && <p className="text-xs text-gray-500">{[gym?.address, gym?.city].filter(Boolean).join(", ")}</p>}
          {gym?.phone && <p className="text-xs text-gray-500">📞 {gym.phone}</p>}
          {gym?.gstNumber && <p className="text-xs text-gray-500">GSTIN {gym.gstNumber}</p>}
          <p className="mt-2 font-bold tracking-wide">PAYMENT RECEIPT</p>
        </div>
        <div className="flex justify-between"><span>Receipt no</span><b>#{p.receiptNo ?? "-"}</b></div>
        <div className="flex justify-between"><span>Date</span><span>{fmtDate(p.createdAt)} {fmtTime(p.createdAt)}</span></div>
        {member && (
          <>
            <div className="flex justify-between"><span>Member</span><span>{member.name} (#{member.memberNo})</span></div>
            <div className="flex justify-between"><span>Mobile</span><span>{member.phone}</span></div>
          </>
        )}
        <div className="border-t border-dashed my-3" />
        <p className="font-semibold">{what}</p>
        {ms && (
          <div className="text-xs text-gray-600 mt-1 space-y-0.5">
            <div className="flex justify-between"><span>Plan price</span><span>{inr(num(ms.price))}</span></div>
            {num(ms.admissionFee) > 0 && <div className="flex justify-between"><span>Admission</span><span>{inr(num(ms.admissionFee))}</span></div>}
            {num(ms.discount) > 0 && <div className="flex justify-between"><span>Discount</span><span>−{inr(num(ms.discount))}</span></div>}
            <div className="flex justify-between"><span>Total</span><span>{inr(num(ms.total))}</span></div>
          </div>
        )}
        <div className="border-t border-dashed my-3" />
        <div className="flex justify-between text-base"><span className="font-bold">Paid now ({p.method})</span><b>{inr(num(p.amount))}</b></div>
        {p.utr && <div className="flex justify-between text-xs text-gray-600"><span>UTR / ref</span><span>{p.utr}</span></div>}
        {ms && <div className={`flex justify-between ${due > 0 ? "text-red-600 font-semibold" : "text-emerald-700"}`}><span>Balance due</span><span>{due > 0 ? inr(due) : "Nil"}</span></div>}
        <p className="text-center text-xs text-gray-400 mt-5">Thank you! Stay fit 💪</p>
        <PrintButton />
      </div>
    </div>
  );
}
