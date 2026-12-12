"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRightLeft, CalendarCheck, Dumbbell, UserPlus, Users } from "lucide-react";
import { api, peekApi, btnPrimary, btnSoft, Card, inputCls, Modal } from "../gym-ui";

// Owner / manager — kis trainer ke paas kaun client / PT, is mahine kitne session diye, kitne bache, hazri.
// Client ek trainer se doosre pe, ya naye members trainer ko do.

interface Client {
  id: string;
  name: string;
  memberNo: number;
  pt: { used: number; total: number; plan: string } | null;
}
interface Trainer {
  id: string;
  name: string;
  designation: string;
  phone: string | null;
  userId: string | null;
  clients: Client[];
  ptClients: number;
  sessionsLeft: number;
  sessionsThisMonth: number;
  daysPresent: number;
}

export default function TrainersPage() {
  const [d, setD] = useState<{ month: string; trainers: Trainer[]; unassigned: number } | null>(() => peekApi("trainers/report"));
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<Trainer | null>(null);

  const load = useCallback(async () => {
    try {
      setD(await api("trainers/report"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const move = async (memberIds: string[], trainerId: string | null, msg: string) => {
    try {
      await api("trainers/report", { method: "POST", json: { memberIds, trainerId } });
      toast.success(msg);
      setPicked(new Set());
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (!d) return <div className="h-40 bg-white rounded-xl border animate-pulse max-w-5xl" />;
  const monthName = new Date(`${d.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long" });

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Trainers & PT</h1>
      <p className="text-sm text-gray-500 mb-4">
        Who trains whom. PT sessions and attendance are for {monthName}. Give members to a trainer here, or from Member → Details → Trainer.
        {d.unassigned > 0 && <> <b>{d.unassigned}</b> active members have no trainer.</>}
      </p>
      <p className="text-xs text-gray-500 mb-4">Trainer&apos;s login shows only &quot;My clients&quot; by default — change what they see in <Link href="/dashboard/staff" className="text-[#1E6FD9] font-semibold">Staff → Access</Link>.</p>

      {d.trainers.length === 0 && <Card><p className="text-sm text-gray-500 py-6 text-center">No staff yet. Add trainers in Staff (with login) or in Attendance & Salary (without login).</p></Card>}

      <div className="space-y-3">
        {d.trainers.map((t) => (
          <div key={t.id} className="bg-white rounded-xl border border-gray-200">
            <button className="w-full text-left p-4" onClick={() => { setOpen(open === t.id ? null : t.id); setPicked(new Set()); }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-900">{t.name} <span className="text-xs font-normal text-gray-400">{t.designation}{t.userId ? " · has login" : ""}</span></p>
                  <p className="text-xs text-gray-500">{t.phone ?? ""}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-indigo-50 text-indigo-700 font-semibold px-2.5 py-1"><Users className="w-3.5 h-3.5 inline mr-1" />{t.clients.length} clients</span>
                  <span className="rounded-full bg-violet-50 text-violet-700 font-semibold px-2.5 py-1"><Dumbbell className="w-3.5 h-3.5 inline mr-1" />{t.ptClients} PT · {t.sessionsLeft} sessions left</span>
                  <span className="rounded-full bg-emerald-50 text-emerald-700 font-semibold px-2.5 py-1">{t.sessionsThisMonth} PT given in {monthName}</span>
                  <span className="rounded-full bg-gray-100 text-gray-700 font-semibold px-2.5 py-1"><CalendarCheck className="w-3.5 h-3.5 inline mr-1" />{t.daysPresent} days present</span>
                </div>
              </div>
            </button>
            {open === t.id && (
              <div className="border-t px-4 pb-4 pt-3">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <button className={btnSoft} onClick={() => setAdding(t)}><UserPlus className="w-4 h-4" />Give members</button>
                  {picked.size > 0 && (
                    <>
                      <span className="text-sm text-gray-500">{picked.size} selected → move to</span>
                      <select className={`${inputCls} !w-auto`} defaultValue="" onChange={(e) => {
                        const v = e.target.value;
                        if (!v) return;
                        const to = d.trainers.find((x) => x.id === v);
                        move([...picked], v === "none" ? null : v, v === "none" ? "Trainer removed" : `Moved to ${to?.name}`);
                      }}>
                        <option value="">Choose trainer…</option>
                        {d.trainers.filter((x) => x.id !== t.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        <option value="none">— No trainer —</option>
                      </select>
                    </>
                  )}
                </div>
                {t.clients.length === 0 && <p className="text-sm text-gray-400">No clients yet.</p>}
                <div className="divide-y">
                  {t.clients.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 py-2 text-sm">
                      <input type="checkbox" checked={picked.has(c.id)} onChange={(e) => {
                        const n = new Set(picked);
                        if (e.target.checked) n.add(c.id);
                        else n.delete(c.id);
                        setPicked(n);
                      }} />
                      <Link href={`/dashboard/members/${c.id}`} className="flex-1 font-medium text-gray-800">{c.name} <span className="text-xs text-gray-400">#{c.memberNo}</span></Link>
                      {c.pt && <span className="text-xs font-semibold text-violet-700">PT {c.pt.used}/{c.pt.total}</span>}
                      <ArrowRightLeft className="w-3.5 h-3.5 text-gray-300" />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <GiveMembers trainer={adding} onClose={() => setAdding(null)} onGive={async (ids) => { await move(ids, adding!.id, `Given to ${adding!.name}`); setAdding(null); }} />
    </div>
  );
}

function GiveMembers({ trainer, onClose, onGive }: { trainer: Trainer | null; onClose: () => void; onGive: (ids: string[]) => Promise<void> }) {
  const [rows, setRows] = useState<{ id: string; name: string; memberNo: number; status: string }[]>([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!trainer) return;
    setPicked(new Set());
    setQ("");
    api<{ rows: { id: string; name: string; memberNo: number; status: string }[] }>("members?tab=active").then((r) => setRows(r.rows)).catch(() => {});
  }, [trainer]);
  if (!trainer) return null;
  const mine = new Set(trainer.clients.map((c) => c.id));
  const shown = rows.filter((m) => !mine.has(m.id) && (!q || m.name.toLowerCase().includes(q.toLowerCase()) || String(m.memberNo) === q));
  return (
    <Modal open={!!trainer} onClose={onClose} title={`Give members to ${trainer.name}`}>
      <input className={`${inputCls} mb-2`} placeholder="Search member" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-72 overflow-y-auto divide-y border rounded-lg">
        {shown.slice(0, 300).map((m) => (
          <label key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer">
            <input type="checkbox" checked={picked.has(m.id)} onChange={(e) => {
              const n = new Set(picked);
              if (e.target.checked) n.add(m.id);
              else n.delete(m.id);
              setPicked(n);
            }} />
            {m.name} <span className="text-gray-400">#{m.memberNo}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="p-3 text-sm text-gray-400">No members</p>}
      </div>
      <button disabled={!picked.size} className={`${btnPrimary} w-full mt-3`} onClick={() => onGive([...picked])}>
        Give {picked.size} member{picked.size === 1 ? "" : "s"}
      </button>
    </Modal>
  );
}
