"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Phone, UserPlus } from "lucide-react";
import { fmtDate, fmtTime, WA } from "@/lib/gym-shared";
import { api, peekApi, btnPrimary, btnSoft, Field, inputCls, Modal, WaButton } from "../gym-ui";

interface Inquiry {
  id: string;
  name: string;
  phone: string;
  gender: string | null;
  interest: string | null;
  budget: string | null;
  source: string;
  status: string;
  followUpAt: string | null;
  trialDate: string | null;
  notes: string | null;
  createdAt: string;
  followUps: { id: string; note: string; byName: string | null; createdAt: string }[];
}

const STATUS_TONE: Record<string, string> = {
  HOT: "bg-red-50 text-red-700",
  WARM: "bg-orange-50 text-orange-700",
  COLD: "bg-sky-50 text-sky-700",
  JOINED: "bg-emerald-50 text-emerald-700",
  LOST: "bg-gray-100 text-gray-500",
};
const TABS = [["today", "Follow-up due"], ["open", "Open"], ["joined", "Joined"], ["lost", "Not interested"], ["all", "All"]] as const;
const SOURCES = ["WALKIN", "CALL", "QR", "ONLINE", "REFERRAL", "SOCIAL"];

// datetime-local ke liye IST mein
const localInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3600000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
const tomorrow10 = () => new Date(new Date(Date.now() + 5.5 * 3600000 + 86400000).toISOString().slice(0, 10) + "T10:00:00+05:30").toISOString();

function InquiriesInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") || "open";
  type Stats = { total: number; joined: number; lost: number; open: number; dueToday: number };
  const [rows, setRows] = useState<Inquiry[] | null>(() => peekApi<{ rows: Inquiry[] }>(`inquiries?tab=${tab}`)?.rows ?? null);
  const [stats, setStats] = useState<Stats>(() => peekApi<{ stats: Stats }>(`inquiries?tab=${tab}`)?.stats ?? { total: 0, joined: 0, lost: 0, open: 0, dueToday: 0 });
  const [form, setForm] = useState<Partial<Inquiry> | null>(null);
  const [note, setNote] = useState<{ row: Inquiry; text: string; next: string; status: string } | null>(null);
  const [gymName, setGymName] = useState("our gym");

  const load = useCallback(() => {
    api<{ rows: Inquiry[]; stats: typeof stats }>(`inquiries?tab=${tab}`).then((d) => {
      setRows(d.rows);
      setStats(d.stats);
    }).catch((e) => toast.error(e.message));
  }, [tab]);
  useEffect(load, [load]);
  useEffect(() => {
    fetch("/gym/api/auth/me").then((r) => r.json()).then((j) => j?.data?.restaurantName && setGymName(j.data.restaurantName)).catch(() => {});
  }, []);

  const save = async () => {
    if (!form?.name || !form.phone) return toast.error("Enter name and phone");
    try {
      const body = { ...form, followUpAt: form.followUpAt ?? null, trialDate: form.trialDate ? form.trialDate.slice(0, 10) : null };
      if (form.id) await api("inquiries", { method: "PATCH", json: body });
      else await api("inquiries", { method: "POST", json: body });
      toast.success("Saved");
      setForm(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const conversion = stats.total ? Math.round((stats.joined / stats.total) * 100) : 0;

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Inquiries</h1>
        <button className={btnPrimary} onClick={() => setForm({ status: "WARM", source: "WALKIN", followUpAt: tomorrow10() })}>+ New inquiry</button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        <div className="bg-white border rounded-xl p-3"><p className="text-xs text-gray-500">Follow-up due</p><p className="text-xl font-bold text-orange-600">{stats.dueToday}</p></div>
        <div className="bg-white border rounded-xl p-3"><p className="text-xs text-gray-500">Open leads</p><p className="text-xl font-bold">{stats.open}</p></div>
        <div className="bg-white border rounded-xl p-3"><p className="text-xs text-gray-500">Joined</p><p className="text-xl font-bold text-emerald-600">{stats.joined}</p></div>
        <div className="bg-white border rounded-xl p-3"><p className="text-xs text-gray-500">Conversion</p><p className="text-xl font-bold">{conversion}%</p><p className="text-[11px] text-gray-400">{stats.joined} of {stats.total}</p></div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3">
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => router.replace(`/dashboard/inquiries?tab=${k}`)} className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border ${tab === k ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700 border-gray-200"}`}>{l}</button>
        ))}
      </div>

      <div className="space-y-2">
        {rows?.length === 0 && <div className="bg-white border rounded-xl p-8 text-center text-gray-400">No inquiries here</div>}
        {rows?.map((r) => {
          const overdue = r.followUpAt && new Date(r.followUpAt) < new Date() && ["HOT", "WARM", "COLD"].includes(r.status);
          return (
            <div key={r.id} className="bg-white border rounded-xl p-3">
              <div className="flex flex-wrap items-start gap-2">
                <div className="flex-1 min-w-[180px]">
                  <p className="font-semibold text-gray-900">{r.name} <span className={`ml-1 text-[11px] font-bold rounded-full px-2 py-0.5 ${STATUS_TONE[r.status]}`}>{r.status}</span></p>
                  <p className="text-xs text-gray-500">{r.phone} · {r.source} · {fmtDate(r.createdAt)}{r.interest ? ` · ${r.interest}` : ""}{r.budget ? ` · ₹${r.budget}` : ""}</p>
                  {r.followUpAt && <p className={`text-xs font-semibold ${overdue ? "text-red-600" : "text-gray-600"}`}>Follow-up: {fmtDate(r.followUpAt)} {fmtTime(r.followUpAt)}</p>}
                  {r.trialDate && <p className="text-xs text-indigo-600 font-semibold">Free trial: {fmtDate(r.trialDate)}</p>}
                  {r.notes && <p className="text-xs text-gray-600 mt-1">{r.notes}</p>}
                  {r.followUps.length > 0 && (
                    <div className="mt-1 text-xs text-gray-500 space-y-0.5">
                      {r.followUps.slice(0, 3).map((f) => <p key={f.id}>• {fmtDate(f.createdAt)}: {f.note}{f.byName ? ` — ${f.byName}` : ""}</p>)}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <a href={`tel:${r.phone}`} className="p-2 rounded-lg bg-gray-100 text-gray-700" title="Call"><Phone className="w-4 h-4" /></a>
                  <WaButton small label="" phone={r.phone} text={WA.followUp(r.name, gymName)} />
                  {r.status !== "JOINED" && (
                    <>
                      <button className="text-xs font-semibold rounded-lg px-2 py-1 bg-blue-50 text-blue-700" onClick={() => setNote({ row: r, text: "", next: localInput(tomorrow10()), status: r.status })}>+ Follow-up</button>
                      <Link href={`/dashboard/members/new?inquiryId=${r.id}&name=${encodeURIComponent(r.name)}&phone=${r.phone}`} className="text-xs font-semibold rounded-lg px-2 py-1 bg-emerald-50 text-emerald-700 inline-flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" />Join</Link>
                    </>
                  )}
                  <button className="text-xs text-gray-500 px-1" onClick={() => setForm(r)}>Edit</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit inquiry" : "New inquiry"}>
        {form && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name"><input className={inputCls} value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
              <Field label="Mobile"><input className={inputCls} inputMode="tel" value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label="Interested in"><input className={inputCls} placeholder="Weight loss, PT, Zumba…" value={form.interest ?? ""} onChange={(e) => setForm({ ...form, interest: e.target.value })} /></Field>
              <Field label="Budget ₹"><input className={inputCls} value={form.budget ?? ""} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></Field>
              <Field label="Status">
                <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {Object.keys(STATUS_TONE).map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Came from">
                <select className={inputCls} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                  {SOURCES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <div className="col-span-2"><Field label="Next follow-up"><input type="datetime-local" className={inputCls} value={localInput(form.followUpAt ?? null)} onChange={(e) => setForm({ ...form, followUpAt: fromLocal(e.target.value) })} /></Field></div>
              <div className="col-span-2"><Field label="Notes"><textarea rows={2} className={inputCls} value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field></div>
            </div>
            <button className={`${btnPrimary} w-full`} onClick={save}>Save</button>
          </div>
        )}
      </Modal>

      <Modal open={!!note} onClose={() => setNote(null)} title={`Follow-up — ${note?.row.name ?? ""}`}>
        {note && (
          <div className="space-y-3">
            <Field label="What did they say?"><textarea rows={2} className={inputCls} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} autoFocus /></Field>
            <Field label="Status">
              <select className={inputCls} value={note.status} onChange={(e) => setNote({ ...note, status: e.target.value })}>
                {Object.keys(STATUS_TONE).map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Next follow-up"><input type="datetime-local" className={inputCls} value={note.next} onChange={(e) => setNote({ ...note, next: e.target.value })} /></Field>
            <div className="flex gap-2">
              <button className={`${btnPrimary} flex-1`} onClick={async () => {
                try {
                  await api("inquiries", { method: "PATCH", json: { id: note.row.id, followUpNote: note.text || undefined, status: note.status, followUpAt: fromLocal(note.next) } });
                  toast.success("Saved");
                  setNote(null);
                  load();
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}>Save</button>
              <button className={btnSoft} onClick={() => setNote({ ...note, next: "" })}>No more follow-up</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function InquiriesPage() {
  return (
    <Suspense>
      <InquiriesInner />
    </Suspense>
  );
}
