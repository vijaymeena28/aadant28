import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { requireAuth } from "@/lib/api";
import { db } from "@/lib/db";
import { dateKey, MEMBERSHIP_LITE, memberState } from "@/lib/gym";
import { fmtDate } from "@/lib/gym-shared";
import { PrintButton } from "../../receipt/[id]/print-button";

// Member ID card — photo, number, plan, QR (scan = member ka page)
export default async function CardPage({ params }: { params: Promise<{ id: string }> }) {
  // Card pe phone, blood group, photo aur portal QR — API jaisi poori jaanch: membership, role (members), branch,
  // password badla toh purana login band. Sirf session dekhna kaafi nahi tha (Helper / hataya hua staff bhi khol leta).
  const auth = await requireAuth("members");
  if (auth.error) return auth.error.status === 401 ? redirect("/login") : notFound();
  const { ctx } = auth;
  const { id } = await params;
  const m = await db.gymMember.findFirst({
    where: { id, restaurantId: ctx.restaurantId, outletId: ctx.outletId },
    select: { name: true, memberNo: true, phone: true, photo: true, bloodGroup: true, portalToken: true, joinedAt: true, leftAt: true, memberships: { where: { status: "ACTIVE" }, select: MEMBERSHIP_LITE } },
  });
  if (!m) notFound();
  const gym = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true, logo: true, phone: true } });
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "www.aadant28.in";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const qr = await QRCode.toDataURL(`${proto}://${host}/gym/m/${m.portalToken}`, { width: 300, margin: 1 });
  const st = memberState(m);

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-8 print:py-0">
      <div className="mx-auto w-[340px] h-[214px] rounded-2xl overflow-hidden shadow-lg print:shadow-none border bg-white flex">
        <div className="w-[120px] bg-[#0F2E57] text-white flex flex-col items-center justify-center p-2">
          {m.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.photo} alt="" className="w-20 h-20 rounded-full object-cover border-2 border-white" />
          ) : (
            <span className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center text-3xl font-bold">{m.name.slice(0, 1)}</span>
          )}
          <p className="text-xs mt-2 opacity-80">MEMBER</p>
          <p className="text-xl font-black">#{m.memberNo}</p>
        </div>
        <div className="flex-1 p-3 flex flex-col">
          <div className="flex items-center gap-1.5 min-w-0">
            {gym?.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={gym.logo} alt="" className="w-6 h-6 rounded object-contain shrink-0" />
            )}
            <p className="text-[11px] font-bold text-[#1E6FD9] uppercase tracking-wide truncate">{gym?.name}</p>
          </div>
          <p className="text-lg font-extrabold leading-tight mt-1 truncate">{m.name}</p>
          <p className="text-xs text-gray-500">{m.phone}{m.bloodGroup ? ` · ${m.bloodGroup}` : ""}</p>
          <p className="text-xs text-gray-500">Since {fmtDate(dateKey(m.joinedAt))}</p>
          {st.current && <p className="text-xs text-gray-700 mt-1 font-semibold truncate">{st.current.planName} · till {fmtDate(dateKey(st.lastEnd))}</p>}
          <div className="mt-auto flex items-end justify-between">
            <p className="text-[9px] text-gray-400">Scan to see plan,<br />renew & workout</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="" className="w-20 h-20" />
          </div>
        </div>
      </div>
      <div className="max-w-[340px] mx-auto"><PrintButton /></div>
    </div>
  );
}
