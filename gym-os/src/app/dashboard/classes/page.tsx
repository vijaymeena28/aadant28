"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, Card, Field, inputCls, Modal } from "../gym-ui";

// Batches — Zumba / Yoga / CrossFit. Member apne QR link se slot book karte hain.

interface GymClass {
  id: string;
  name: string;
  weekdays: number[];
  startTime: string;
  durationMin: number;
  capacity: number;
  trainerName: string | null;
  isActive: boolean;
  bookings: { id: string; memberId: string }[];
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

type Form = Omit<GymClass, "id" | "bookings"> & { id?: string };

export default function ClassesPage() {
  const [date, setDate] = useState(today());
  const [data, setData] = useState<{ classes: GymClass[]; members: Record<string, { name: string; memberNo: number; phone: string }> } | null>(() => peekApi(`classes?date=${today()}`));
  const [form, setForm] = useState<Form | null>(null);

  const load = useCallback(() => {
    api<typeof data>(`classes?date=${date}`).then(setData).catch((e) => toast.error(e.message));
  }, [date]);
  useEffect(load, [load]);

  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Classes & batches</h1>
        <button className={btnPrimary} onClick={() => setForm({ name: "", weekdays: [1, 2, 3, 4, 5, 6], startTime: "07:00", durationMin: 60, capacity: 20, trainerName: "", isActive: true })}>+ Class</button>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <input type="date" className={`${inputCls} max-w-[180px]`} value={date} onChange={(e) => setDate(e.target.value)} />
        <span className="text-sm text-gray-500">Bookings for {DAYS[dow]}</span>
      </div>
      {data?.classes.length === 0 && <div className="bg-white border rounded-xl p-8 text-center text-gray-400">Add Zumba, Yoga, CrossFit batches. Members book a slot from their QR link.</div>}
      <div className="space-y-3">
        {data?.classes.map((c) => {
          const runs = c.weekdays.includes(dow);
          return (
            <Card key={c.id} className={c.isActive ? "" : "opacity-60"} title={<span>{c.name} <span className="text-sm font-normal text-gray-500">{t12(c.startTime)} · {c.durationMin} min{c.trainerName ? ` · ${c.trainerName}` : ""}</span></span>} action={
              <div className="flex gap-2 items-center">
                <button className="text-xs font-semibold text-[#1E6FD9]" onClick={() => setForm({ ...c })}>Edit</button>
                <button className="p-1 text-red-500" onClick={async () => {
                  if (!(await confirmDialog(`Delete class "${c.name}"?`))) return;
                  await api(`classes?id=${c.id}`, { method: "DELETE" }).catch(() => {});
                  load();
                }}><Trash2 className="w-4 h-4" /></button>
              </div>
            }>
              <p className="text-xs text-gray-500 mb-2">{c.weekdays.map((d) => DAYS[d]).join(", ")} · max {c.capacity}</p>
              {runs ? (
                <>
                  <p className="text-sm font-semibold">{c.bookings.length} / {c.capacity} booked</p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {c.bookings.map((b) => {
                      const m = data.members[b.memberId];
                      return <span key={b.id} className="text-xs bg-lime-50 text-lime-800 rounded-full px-2 py-0.5">{m ? `${m.name} #${m.memberNo}` : "Member"}</span>;
                    })}
                  </div>
                </>
              ) : <p className="text-sm text-gray-400">No class on this day</p>}
            </Card>
          );
        })}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit class" : "New class"}>
        {form && (
          <div className="space-y-3">
            <Field label="Name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Morning Zumba" /></Field>
            <Field label="Days">
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((d, i) => (
                  <button key={d} type="button" onClick={() => setForm({ ...form, weekdays: form.weekdays.includes(i) ? form.weekdays.filter((x) => x !== i) : [...form.weekdays, i].sort() })}
                    className={`px-2.5 py-1 rounded-lg text-sm border ${form.weekdays.includes(i) ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white"}`}>{d}</button>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Time"><input type="time" className={inputCls} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></Field>
              <Field label="Minutes"><input type="number" className={inputCls} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) || 60 })} /></Field>
              <Field label="Max people"><input type="number" className={inputCls} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) || 1 })} /></Field>
            </div>
            <Field label="Trainer"><input className={inputCls} value={form.trainerName ?? ""} onChange={(e) => setForm({ ...form, trainerName: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Open for booking</label>
            <button className={`${btnPrimary} w-full`} disabled={!form.name.trim() || !form.weekdays.length} onClick={async () => {
              try {
                await api("classes", { method: form.id ? "PATCH" : "POST", json: { ...form, trainerName: form.trainerName || null } });
                setForm(null);
                load();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}>Save</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
