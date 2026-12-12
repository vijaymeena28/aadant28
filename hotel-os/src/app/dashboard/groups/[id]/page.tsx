"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Printer } from "lucide-react";
import { promptDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { BOOKING_STATUS, ID_TYPES, PAY_METHODS, api, peekApi, btnPrimary, btnSoft, inr, input, shortDate, type BookingStatus } from "@/lib/hotel/ui";

// Group ka page — sab rooms, sab ek saath check-in / check-out, group ka paisa, company ke naam GST bill
interface Room {
  id: string;
  bookingNumber: string;
  status: BookingStatus;
  roomNumber: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  total: number;
  paid: number;
  due: number;
}
interface Group {
  id: string;
  groupNumber: string;
  name: string;
  companyName: string | null;
  companyGstin: string | null;
  companyAddress: string | null;
  contactName: string;
  contactPhone: string;
  notes: string | null;
  billNumber: string | null;
  rooms: Room[];
  totals: { taxable: number; tax: number; extras: number; total: number; paid: number; due: number };
  allOut: boolean;
}

export default function GroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  // Pichhli baar ka data (isi tab mein) — turant dikhe, taaza peeche se aa jaata hai
  const [g, setG] = useState<Group | null>(() => peekApi<Group>(`/hotel/api/groups/${id}`));
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState({ amount: "", method: "CASH" });

  const load = async () => {
    const r = await api<Group>(`/hotel/api/groups/${id}`);
    if (r.ok) setG(r.data);
    else toast.error(r.error);
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Har room pe ek-ek — jo fail ho uska kaaran dikhao
  const runAll = async (rooms: Room[], body: object, done: string) => {
    setBusy(true);
    const failed: string[] = [];
    for (const r of rooms) {
      const res = await api(`/hotel/api/bookings/${r.id}`, "PATCH", body);
      if (!res.ok) failed.push(`Room ${r.roomNumber}: ${res.error}`);
    }
    setBusy(false);
    if (failed.length) toast.error(failed.join("\n"), { duration: 12000 });
    else toast.success(done);
    load();
  };

  const checkInAll = async () => {
    const list = g!.rooms.filter((r) => r.status === "RESERVED");
    const idNumber = await promptDialog(`ID number of ${g!.contactName} (contact person) for check-in`, "", { confirmLabel: "Check in all" });
    if (idNumber === null || !idNumber.trim()) return;
    runAll(list, { action: "checkin", guest: { idType: ID_TYPES[0].value, idNumber } }, `${list.length} rooms checked in`);
  };

  const checkOutAll = () => {
    const list = g!.rooms.filter((r) => r.status === "CHECKED_IN");
    // Group ka paisa group bill pe — har room ka baaki group mein
    runAll(list, { action: "checkout", allowDue: true }, `${list.length} rooms checked out`);
  };

  const groupPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ message: string }>(`/hotel/api/groups/${id}`, "PATCH", { action: "pay", amount: pay.amount, method: pay.method });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.data.message);
    setPay({ ...pay, amount: "" });
    load();
  };

  const makeBill = async () => {
    setBusy(true);
    const r = await api<{ message: string }>(`/hotel/api/groups/${id}`, "PATCH", { action: "bill" });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    window.open(`/hotel/print/group-bill/${id}`, "_blank");
    load();
  };

  const editCompany = async () => {
    const companyName = await promptDialog("Company name", g!.companyName ?? "");
    if (companyName === null) return;
    const companyGstin = await promptDialog("Company GSTIN (15 characters, or empty)", g!.companyGstin ?? "");
    if (companyGstin === null) return;
    const r = await api(`/hotel/api/groups/${id}`, "PATCH", { action: "update", companyName, companyGstin });
    if (!r.ok) return toast.error(r.error);
    load();
  };

  if (!g) return <PageSkeleton />;
  const reserved = g.rooms.filter((r) => r.status === "RESERVED").length;
  const inHouse = g.rooms.filter((r) => r.status === "CHECKED_IN").length;

  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/groups" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-3"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Group bookings</Link>
      <h1 className="text-2xl font-bold text-gray-900">{g.name}</h1>
      <p className="text-sm text-gray-500">{g.groupNumber} · {g.contactName} · <a href={`tel:${g.contactPhone}`} className="text-[#1558B0]">{g.contactPhone}</a></p>
      <p className="text-sm text-gray-700 mt-1">
        {g.companyName ? <><b>{g.companyName}</b>{g.companyGstin ? ` · GSTIN ${g.companyGstin}` : ""}</> : <span className="text-gray-500">No company on the bill</span>}{" "}
        <button onClick={editCompany} className="text-[#1558B0] underline text-xs ml-1">edit</button>
      </p>

      <div className="flex flex-wrap gap-2 my-4">
        {reserved > 0 && <button disabled={busy} onClick={checkInAll} className={btnPrimary}>Check in all ({reserved})</button>}
        {inHouse > 0 && <button disabled={busy} onClick={checkOutAll} className={btnPrimary}>Check out all ({inHouse})</button>}
        {g.allOut && (
          <button disabled={busy} onClick={makeBill} className={`${btnPrimary} inline-flex items-center gap-2`}>
            <Printer className="w-4 h-4" aria-hidden="true" /> {g.billNumber ? `Group bill ${g.billNumber}` : "Make group GST bill"}
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto mb-4">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-gray-50 border-b">
            <tr className="text-left text-xs text-gray-500 uppercase">
              {["Room", "Booking", "Dates", "Status", "Total", "Paid", "Due"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {g.rooms.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-semibold">{r.roomNumber} <span className="text-xs font-normal text-gray-500">{r.roomType}</span></td>
                <td className="px-3 py-2"><Link href={`/dashboard/bookings/${r.id}`} className="text-[#1558B0] underline">{r.bookingNumber}</Link></td>
                <td className="px-3 py-2">{shortDate(r.checkIn)} → {shortDate(r.checkOut)}</td>
                <td className="px-3 py-2"><span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${BOOKING_STATUS[r.status].badge}`}>{BOOKING_STATUS[r.status].label}</span></td>
                <td className="px-3 py-2">{inr(r.total)}</td>
                <td className="px-3 py-2">{inr(r.paid)}</td>
                <td className={`px-3 py-2 font-medium ${r.due > 0.5 ? "text-red-600" : "text-green-700"}`}>{inr(Math.max(0, r.due))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2">
            <tr className="font-bold">
              <td className="px-3 py-2" colSpan={4}>Group total</td>
              <td className="px-3 py-2">{inr(g.totals.total)}</td>
              <td className="px-3 py-2">{inr(g.totals.paid)}</td>
              <td className={`px-3 py-2 ${g.totals.due > 0.5 ? "text-red-600" : "text-green-700"}`}>{inr(Math.max(0, g.totals.due))}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <form onSubmit={groupPay} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium text-gray-700">
          Group payment (₹)
          <input type="number" min={1} className={`${input} mt-1 w-40`} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required />
        </label>
        <label className="text-sm font-medium text-gray-700">
          Paid by
          <select className={`${input} mt-1`} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
            {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <button disabled={busy} className={btnSoft}>Add payment</button>
        <p className="text-xs text-gray-500 w-full">Split across rooms that still have a balance.</p>
      </form>
    </div>
  );
}
