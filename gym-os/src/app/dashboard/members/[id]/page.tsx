"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  ArrowLeft, CalendarPlus, Copy, Dumbbell, QrCode, KeyRound, Pause, Phone, Play, Printer, ScanLine, Trash2, UserX, Wallet,
} from "lucide-react";
import { fmtDate, fmtTime, inr, PAY_METHODS, WA } from "@/lib/gym-shared";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, btnSoft, Card, Field, inputCls, Modal, portalUrl, StatusBadge, WaButton } from "../../gym-ui";
import { emptyMember, MemberForm, memberPayload, type MemberValue } from "../member-form";
import { emptyPlanValue, PlanPicker, planPayload } from "../plan-picker";
import { ChartEditor, ChartView, type ChartDay } from "../../training/chart-editor";
import { ProgressPanel } from "./progress";
import { HistoryTab } from "./history";

interface Membership {
  id: string;
  planName: string;
  category: string;
  startDate: string;
  endDate: string;
  total: string;
  paid: string;
  discount: string;
  admissionFee: string;
  ptSessions: number;
  ptUsed: number;
  frozenFrom: string | null;
  freezeDaysUsed: number;
  maxFreezeDays: number;
  status: string;
  trainerId: string | null;
}

interface Payment {
  id: string;
  amount: string;
  method: string;
  kind: string;
  status: string;
  receiptNo: number | null;
  utr: string | null;
  note: string | null;
  createdAt: string;
  membershipId: string | null;
}

interface Chart {
  id: string;
  kind: string;
  name: string;
  days: ChartDay[];
  madeBy?: string | null;
  mine?: boolean;
}

interface Data {
  member: {
    id: string; memberNo: number; name: string; phone: string; email: string | null; gender: string | null; dob: string | null;
    anniversary: string | null; address: string | null; emergencyName: string | null; emergencyPhone: string | null; bloodGroup: string | null;
    medicalNotes: string | null; notes: string | null; photo: string | null; pin: string; portalToken: string; trainerId: string | null;
    joinedAt: string; leftAt: string | null; lastVisitAt: string | null; source: string; noReminders: boolean;
    memberships: Membership[];
    payments: Payment[];
    attendance: { id: string; date: string; checkInAt: string; source: string }[];
    progress: { id: string; date: string; weight: string | null; bodyFat: string | null; chest: string | null; waist: string | null; hips: string | null; biceps: string | null; thigh: string | null; photo: string | null; note: string | null }[];
  };
  state: { status: string; daysLeft: number | null; dues: number; current: Membership | null };
  charts: Chart[];
  pt: { id: string; byName: string | null; note: string | null; createdAt: string; membershipId: string }[];
  trainers: { id: string; name: string }[];
  referredBy: { id: string; name: string; memberNo: number } | null;
  referrals: { id: string; name: string; memberNo: number }[];
  gymName: string;
  renewalOffer: string | null;
  showMoney: boolean;
  // DPDP — member ka data hatana (sirf owner / manager)
  canDelete?: boolean;
  totalPaid: number;
  visits: { count: number; first: string | null };
}

const TABS = ["History", "Plans", "Payments", "Attendance", "Progress", "Workout & Diet", "Details"] as const;
const key = (d: string | null) => (d ? d.slice(0, 10) : "");

export default function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [d, setD] = useState<Data | null>(() => peekApi<Data>(`members/${id}`));
  const [tab, setTab] = useState<(typeof TABS)[number]>("History");
  // "My clients" se ?tab=diet / ?tab=progress — seedha wahi tab
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "diet") setTab("Workout & Diet");
    else if (t === "progress") setTab("Progress");
  }, []);
  const [renewOpen, setRenewOpen] = useState(false);
  const [payFor, setPayFor] = useState<Membership | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setD(await api<Data>(`members/${id}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (!d) return <div className="h-40 bg-white rounded-xl border animate-pulse max-w-5xl" />;
  const m = d.member;
  const link = portalUrl(m.portalToken);

  const act = async (msId: string, body: Record<string, unknown>, ok: string) => {
    try {
      const r = await api<{ days?: number }>(`memberships/${msId}`, { method: "PATCH", json: body });
      toast.success(r?.days !== undefined ? `${ok} — plan extended by ${r.days} days` : ok);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const memberAction = async (action: string, ok: string) => {
    try {
      await api(`members/${id}`, { method: "PATCH", json: { action } });
      toast.success(ok);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const checkIn = async () => {
    try {
      const r = await api<{ already: boolean; status: string }>("attendance", { method: "POST", json: { memberId: id } });
      toast.success(r.already ? "Already checked in today" : "Checked in ✅");
      if (r.status !== "ACTIVE") toast.warning("Plan is not active — please renew");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="max-w-5xl">
      <Link href="/dashboard/members" className="inline-flex items-center gap-1 text-sm text-gray-500 mb-3"><ArrowLeft className="w-4 h-4" />Members</Link>

      {/* Upar — member ka card */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
        <div className="flex flex-wrap items-start gap-4">
          {m.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.photo} alt="" className="w-20 h-20 rounded-full object-cover border" />
          ) : (
            <span className="w-20 h-20 rounded-full bg-pink-50 text-pink-700 text-2xl font-bold flex items-center justify-center">{m.name.slice(0, 1)}</span>
          )}
          <div className="flex-1 min-w-[200px]">
            <h1 className="text-xl font-bold text-gray-900">{m.name} <span className="text-gray-400 font-normal text-base">#{m.memberNo}</span></h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <StatusBadge status={d.state.status} daysLeft={d.state.daysLeft} />
              {d.state.dues > 0 && <span className="text-xs font-bold text-red-600 bg-red-50 rounded-full px-2 py-0.5">Due {inr(d.state.dues)}</span>}
              {m.medicalNotes && <span className="text-xs font-semibold text-amber-700 bg-amber-50 rounded-full px-2 py-0.5">⚠ {m.medicalNotes}</span>}
            </div>
            <p className="text-sm text-gray-500 mt-1">
              {m.phone} · Joined {fmtDate(m.joinedAt)}
              {m.lastVisitAt && ` · Last visit ${fmtDate(m.lastVisitAt)}`}
              {d.showMoney && ` · Paid till now ${inr(d.totalPaid)}`}
            </p>
            {d.state.current && (
              <p className="text-sm text-gray-700 mt-1">
                <b>{d.state.current.planName}</b> · {fmtDate(d.state.current.startDate)} → {fmtDate(d.state.current.endDate)}
                {d.state.current.ptSessions > 0 && ` · PT ${d.state.current.ptUsed}/${d.state.current.ptSessions}`}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          {d.showMoney && <button onClick={() => setRenewOpen(true)} className={btnPrimary}><CalendarPlus className="w-4 h-4" />Renew / new plan</button>}
          <button onClick={checkIn} className={btnSoft}><ScanLine className="w-4 h-4" />Check-in</button>
          <a href={`tel:${m.phone}`} className={btnSoft}><Phone className="w-4 h-4" />Call</a>
          <WaButton phone={m.phone} label="WhatsApp" text={() =>
            d.state.dues > 0 ? WA.dues(m.name, d.gymName, d.state.dues, link)
            : d.state.status === "ACTIVE" && (d.state.daysLeft ?? 99) > 7 ? WA.welcome(m.name, d.gymName, m.memberNo, m.pin, link)
            : WA.renewal(m.name, d.gymName, d.state.daysLeft ?? 0, link, d.renewalOffer)
          } />
          <button
            className={btnSoft}
            onClick={async () => {
              setQr(await QRCode.toDataURL(link, { width: 400, margin: 1 }));
            }}
          >
            <QrCode className="w-4 h-4" />Member QR / card
          </button>
          <button className={btnSoft} onClick={() => { navigator.clipboard.writeText(link); toast.success("Member link copied"); }}><Copy className="w-4 h-4" />Copy link</button>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3">
        {TABS.filter((t) => d.showMoney || t !== "Payments").map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border ${tab === t ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700 border-gray-200"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "History" && <HistoryTab plans={m.memberships} payments={m.payments} leftAt={m.leftAt} showMoney={d.showMoney} visits={d.visits} />}

      {tab === "Plans" && (
        <div className="space-y-3">
          {m.memberships.length === 0 && <Card><p className="text-sm text-gray-500 py-4">No plan yet.</p></Card>}
          {m.memberships.map((ms) => {
            const due = Number(ms.total) - Number(ms.paid);
            const cancelled = ms.status === "CANCELLED";
            return (
              <div key={ms.id} className={`bg-white rounded-xl border p-4 ${cancelled ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">{ms.planName} <span className="text-xs text-gray-400">{ms.category}</span></p>
                    <p className="text-sm text-gray-500">{fmtDate(ms.startDate)} → {fmtDate(ms.endDate)}{ms.freezeDaysUsed > 0 && ` · frozen ${ms.freezeDaysUsed}d`}</p>
                    {ms.frozenFrom && <p className="text-sm font-semibold text-sky-700">❄ Frozen since {fmtDate(ms.frozenFrom)}</p>}
                    {cancelled && <p className="text-sm font-semibold text-gray-500">Cancelled</p>}
                  </div>
                  {d.showMoney && (
                    <div className="text-right text-sm">
                      <p>Total <b>{inr(Number(ms.total))}</b></p>
                      <p className={due > 0 ? "text-red-600 font-bold" : "text-emerald-600"}>{due > 0 ? `Due ${inr(due)}` : "Fully paid"}</p>
                    </div>
                  )}
                </div>
                {ms.ptSessions > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Dumbbell className="w-4 h-4 text-indigo-600" />
                    <span className="text-sm">PT sessions <b>{ms.ptUsed}</b> / {ms.ptSessions} used</span>
                    <div className="flex-1 min-w-[80px] h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, (ms.ptUsed / ms.ptSessions) * 100)}%` }} />
                    </div>
                    {!cancelled && <button className="text-xs font-semibold text-indigo-700 bg-indigo-50 rounded-lg px-2 py-1" onClick={() => act(ms.id, { action: "pt" }, "PT session marked")}>+ Mark session</button>}
                    {ms.ptUsed > 0 && <button className="text-xs text-gray-500" onClick={() => act(ms.id, { action: "ptUndo" }, "Last session removed")}>Undo</button>}
                  </div>
                )}
                {!cancelled && d.showMoney && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {due > 0 && <button className="text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-emerald-50 text-emerald-700" onClick={() => setPayFor(ms)}><Wallet className="w-3.5 h-3.5 inline mr-1" />Collect {inr(due)}</button>}
                    {ms.frozenFrom ? (
                      <button className="text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-sky-50 text-sky-700" onClick={() => act(ms.id, { action: "unfreeze" }, "Unfrozen")}><Play className="w-3.5 h-3.5 inline mr-1" />Unfreeze</button>
                    ) : (
                      <button className="text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-sky-50 text-sky-700" onClick={async () => {
                        if (await confirmDialog(`Freeze from today? When you unfreeze, the plan moves ahead by the same days.${ms.maxFreezeDays ? ` (Plan allows ${ms.maxFreezeDays} days, used ${ms.freezeDaysUsed})` : ""}`)) act(ms.id, { action: "freeze" }, "Plan frozen");
                      }}><Pause className="w-3.5 h-3.5 inline mr-1" />Freeze</button>
                    )}
                    <button className="text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-gray-100 text-gray-700" onClick={async () => {
                      const v = await promptDialog("Add days to this plan (use minus to reduce, e.g. -2)", "7");
                      const n = Number(v);
                      if (v && Number.isInteger(n) && n !== 0) act(ms.id, { action: "extend", days: n }, `Plan changed by ${n} days`);
                    }}>± Days</button>
                    <button className="text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-red-50 text-red-600" onClick={async () => {
                      if (await confirmDialog("Cancel this plan? Payments stay in records.")) act(ms.id, { action: "cancel" }, "Plan cancelled");
                    }}>Cancel plan</button>
                  </div>
                )}
              </div>
            );
          })}
          {d.pt.length > 0 && (
            <Card title="PT session log">
              {d.pt.slice(0, 15).map((p) => (
                <p key={p.id} className="text-sm text-gray-600 py-1 border-b last:border-0">{fmtDate(p.createdAt)} {fmtTime(p.createdAt)} · {p.byName ?? "-"}{p.note ? ` · ${p.note}` : ""}</p>
              ))}
            </Card>
          )}
        </div>
      )}

      {tab === "Payments" && (
        <Card title="Payments" action={<button className={btnSoft} onClick={() => setPayFor({ id: "", planName: "Other" } as Membership)}>+ Other payment</button>}>
          {m.payments.length === 0 && <p className="text-sm text-gray-400 py-3">No payments yet</p>}
          {m.payments.map((p) => (
            <div key={p.id} className="flex items-center gap-2 py-2 border-b last:border-0">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{inr(Number(p.amount))} <span className="text-xs text-gray-400">{p.method} · {p.kind}</span></p>
                <p className="text-xs text-gray-500">{fmtDate(p.createdAt)} {fmtTime(p.createdAt)}{p.receiptNo ? ` · #${p.receiptNo}` : ""}{p.utr ? ` · UTR ${p.utr}` : ""}{p.note ? ` · ${p.note}` : ""}</p>
              </div>
              {p.status !== "PAID" && <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-amber-50 text-amber-700">{p.status}</span>}
              {p.status === "PAID" && (
                <>
                  <a href={`/gym/print/receipt/${p.id}`} target="_blank" className="p-1.5 text-gray-500" title="Print receipt"><Printer className="w-4 h-4" /></a>
                  <WaButton small label="" phone={m.phone} text={WA.receipt(m.name, d.gymName, Number(p.amount), p.receiptNo, link)} />
                </>
              )}
            </div>
          ))}
        </Card>
      )}

      {tab === "Attendance" && (
        <Card title={`Attendance (last ${m.attendance.length} visits)`}>
          {m.attendance.length === 0 && <p className="text-sm text-gray-400 py-3">No visits yet</p>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {m.attendance.map((a) => (
              <div key={a.id} className="text-sm bg-emerald-50 rounded-lg px-2 py-1.5">
                <b>{fmtDate(a.date)}</b>
                <span className="block text-xs text-gray-500">{fmtTime(a.checkInAt)} · {a.source === "QR" ? "QR" : "Desk"}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "Progress" && <ProgressPanel memberId={id} rows={m.progress} onChange={load} />}

      {tab === "Workout & Diet" && (
        <MemberCharts
          memberId={id}
          charts={d.charts}
          onChange={load}
          send={d.charts.length > 0 ? <WaButton phone={m.phone} label="Send plan on WhatsApp" text={WA.plan(m.name, d.gymName, d.trainers.find((t) => t.id === m.trainerId)?.name ?? null, link)} /> : null}
        />
      )}

      {tab === "Details" && <DetailsTab d={d} onSaved={load} memberAction={memberAction} />}

      {/* Renew */}
      <RenewModal open={renewOpen} onClose={() => setRenewOpen(false)} memberId={id} trainers={d.trainers} lastEnd={d.state.current?.endDate ?? null} onDone={(receipt) => {
        setRenewOpen(false);
        toast.success(receipt ? `Plan added · Receipt #${receipt}` : "Plan added");
        load();
      }} />

      {/* Paisa lo */}
      <PayModal ms={payFor} memberId={id} onClose={() => setPayFor(null)} onDone={() => { setPayFor(null); load(); }} />

      <Modal open={!!qr} onClose={() => setQr(null)} title="Member QR">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt="" className="w-56 h-56 mx-auto" />}
          <p className="font-bold mt-2">{m.name} · #{m.memberNo}</p>
          <p className="text-sm text-gray-500">PIN {m.pin}</p>
          <p className="text-xs text-gray-400 mt-1 break-all">{link}</p>
          <div className="flex justify-center gap-2 mt-4">
            <a href={`/gym/print/card/${id}`} target="_blank" className={btnPrimary}><Printer className="w-4 h-4" />Print ID card</a>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function RenewModal({ open, onClose, memberId, trainers, lastEnd, onDone }: { open: boolean; onClose: () => void; memberId: string; trainers: { id: string; name: string }[]; lastEnd: string | null; onDone: (receipt: number | null) => void }) {
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const nextStart = lastEnd && lastEnd.slice(0, 10) >= today ? new Date(new Date(lastEnd).getTime() + 86400000).toISOString().slice(0, 10) : today;
  const [v, setV] = useState(emptyPlanValue(nextStart));
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setV(emptyPlanValue(nextStart));
  }, [open, nextStart]);
  return (
    <Modal open={open} onClose={onClose} title="Renew / new plan">
      <PlanPicker value={v} onChange={setV} withAdmission={false} trainers={trainers} />
      <button
        disabled={saving || (!v.planId && !v.planName)}
        className={`${btnPrimary} w-full mt-4`}
        onClick={async () => {
          setSaving(true);
          try {
            const r = await api<{ receiptNo: number | null }>("memberships", { method: "POST", json: { memberId, ...planPayload(v) } });
            onDone(r.receiptNo);
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      >
        {saving ? "Saving…" : "Save plan"}
      </button>
    </Modal>
  );
}

function PayModal({ ms, memberId, onClose, onDone }: { ms: Membership | null; memberId: string; onClose: () => void; onDone: () => void }) {
  const due = ms?.id ? Number(ms.total) - Number(ms.paid) : 0;
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState("CASH");
  const [note, setNote] = useState("");
  const [utr, setUtr] = useState("");
  useEffect(() => {
    setAmount(due > 0 ? due : 0);
    setNote("");
    setUtr("");
  }, [ms, due]);
  return (
    <Modal open={!!ms} onClose={onClose} title={ms?.id ? `Collect for ${ms.planName}` : "Other payment"}>
      <div className="space-y-3">
        <Field label="Amount ₹"><input type="number" className={inputCls} value={amount || ""} onChange={(e) => setAmount(Number(e.target.value) || 0)} /></Field>
        <Field label="Paid by">
          <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        {(method === "UPI" || method === "BANK") && (
          <Field label="UTR / reference no (optional)"><input className={inputCls} inputMode="numeric" maxLength={40} value={utr} onChange={(e) => setUtr(e.target.value)} /></Field>
        )}
        <Field label="Note"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={ms?.id ? "" : "e.g. locker fee"} /></Field>
        <button
          className={`${btnPrimary} w-full`}
          onClick={async () => {
            try {
              const r = await api<{ id: string; receiptNo: number }>("payments", {
                method: "POST",
                json: { memberId, membershipId: ms?.id || null, amount, method, kind: ms?.id ? "MEMBERSHIP" : "OTHER", note: note || null, utr: (method === "UPI" || method === "BANK") && utr.trim() ? utr.trim() : null },
              });
              toast.success(`Saved · Receipt #${r.receiptNo}`);
              window.open(`/gym/print/receipt/${r.id}`, "_blank");
              onDone();
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          Save & print receipt
        </button>
      </div>
    </Modal>
  );
}

function MemberCharts({ memberId, charts, onChange, send }: { memberId: string; charts: Chart[]; onChange: () => void; send?: React.ReactNode }) {
  const [templates, setTemplates] = useState<Chart[]>([]);
  const [editing, setEditing] = useState<Chart | null>(null);
  useEffect(() => {
    // Health tips (Fitness Corner) member ko dene wale nahi
    api<Chart[]>("charts").then((r) => setTemplates(r.filter((t) => t.kind !== "TIPS"))).catch(() => {});
  }, []);
  const assign = async (templateId: string) => {
    try {
      await api("charts", { method: "POST", json: { assign: { templateId, memberIds: [memberId] } } });
      toast.success("Chart given");
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <div className="space-y-3">
      <Card title="Give a chart">
        <div className="flex flex-wrap gap-2">
          <select className={`${inputCls} max-w-xs`} defaultValue="" onChange={(e) => e.target.value && assign(e.target.value)}>
            <option value="">From template…</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.kind === "DIET" ? "🥗" : "🏋️"} {t.name}</option>)}
          </select>
          <button className={btnSoft} onClick={() => setEditing({ id: "", kind: "WORKOUT", name: "Workout plan", days: [{ title: "Day 1", items: [] }] })}>+ New workout</button>
          <button className={btnSoft} onClick={() => setEditing({ id: "", kind: "DIET", name: "Diet plan", days: [{ title: "Breakfast", items: [] }] })}>+ New diet</button>
        </div>
        <p className="text-xs text-gray-400 mt-2">Member sees these charts on their QR / link.</p>
        {send && <div className="mt-2">{send}</div>}
      </Card>
      {charts.map((c) => (
        <Card key={c.id} title={<>{c.kind === "DIET" ? "🥗" : "🏋️"} {c.name}{c.madeBy && <span className="block text-xs font-normal text-gray-400">by {c.madeBy}</span>}</>} action={
          <div className="flex gap-1">
            <button className="text-xs font-semibold text-[#1E6FD9]" onClick={() => setEditing(c)}>Edit</button>
            <button className="p-1 text-red-500" onClick={async () => {
              if (!(await confirmDialog("Remove this chart?"))) return;
              await api(`charts?id=${c.id}`, { method: "DELETE" }).catch(() => {});
              onChange();
            }}><Trash2 className="w-4 h-4" /></button>
          </div>
        }>
          <ChartView days={c.days} />
        </Card>
      ))}
      <ChartEditor chart={editing} memberId={memberId} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange(); }} />
    </div>
  );
}

function DetailsTab({ d, onSaved, memberAction }: { d: Data; onSaved: () => void; memberAction: (a: string, ok: string) => void }) {
  const m = d.member;
  const [v, setV] = useState<MemberValue>(() => ({
    ...emptyMember(),
    name: m.name, phone: m.phone, email: m.email ?? "", gender: m.gender ?? "", dob: key(m.dob), anniversary: key(m.anniversary),
    address: m.address ?? "", emergencyName: m.emergencyName ?? "", emergencyPhone: m.emergencyPhone ?? "", bloodGroup: m.bloodGroup ?? "",
    medicalNotes: m.medicalNotes ?? "", notes: m.notes ?? "", photo: m.photo, trainerId: m.trainerId, joinedAt: key(m.joinedAt),
  }));
  const [saving, setSaving] = useState(false);
  return (
    <div className="space-y-3">
      <Card title="Details">
        <MemberForm value={v} onChange={setV} trainers={d.trainers} more />
        <button disabled={saving} className={`${btnPrimary} mt-4`} onClick={async () => {
          setSaving(true);
          try {
            await api(`members/${m.id}`, { method: "PATCH", json: memberPayload(v) });
            toast.success("Saved");
            onSaved();
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}>{saving ? "Saving…" : "Save details"}</button>
      </Card>
      <Card title="Referral">
        <p className="text-sm text-gray-600">Referred by: {d.referredBy ? <Link className="text-[#1E6FD9] font-semibold" href={`/dashboard/members/${d.referredBy.id}`}>{d.referredBy.name} #{d.referredBy.memberNo}</Link> : "—"}</p>
        <p className="text-sm text-gray-600 mt-1">Brought {d.referrals.length} member{d.referrals.length === 1 ? "" : "s"}{d.referrals.length > 0 && ": "}
          {d.referrals.map((r, i) => <span key={r.id}>{i > 0 && ", "}<Link className="text-[#1E6FD9]" href={`/dashboard/members/${r.id}`}>{r.name}</Link></span>)}
        </p>
      </Card>
      {d.showMoney && (
        <Card title="Access & status">
          <div className="flex flex-wrap gap-2">
            <button className={btnSoft} onClick={() => memberAction("resetPin", "New PIN made")}><KeyRound className="w-4 h-4" />New PIN (now {m.pin})</button>
            <button className={btnSoft} onClick={async () => { if (await confirmDialog("Make a new member link? The old link / QR will stop working.")) memberAction("newLink", "New link made"); }}>New link / QR</button>
            <button className={btnSoft} onClick={() => memberAction(m.noReminders ? "remindOn" : "remindOff", m.noReminders ? "Renewal reminders on" : "Renewal reminders off for this member")}>
              {m.noReminders ? "🔕 Reminders off — turn on" : "🔔 Stop renewal reminders"}
            </button>
            {m.leftAt ? (
              <button className={btnSoft} onClick={() => memberAction("rejoin", "Member is back")}>Mark as rejoined</button>
            ) : (
              <button className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 text-red-600 text-sm font-medium" onClick={async () => { if (await confirmDialog("Mark this member as left the gym? History stays.")) memberAction("left", "Marked as left"); }}><UserX className="w-4 h-4" />Left the gym</button>
            )}
            {/* DPDP — member ne apna data hatane ko kaha */}
            {d.canDelete && (
              <button
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-600 text-sm font-medium"
                onClick={async () => {
                  const ok = await confirmDialog(
                    `Delete ${m.name} and all their data? Their details, photo, plans, attendance and progress are removed. Payments stay in your records without the name. This cannot be undone.`,
                    { confirmLabel: "Delete", danger: true }
                  );
                  if (!ok) return;
                  try {
                    await api(`members/${m.id}`, { method: "DELETE" });
                    toast.success("Member deleted");
                    window.location.href = "/gym/dashboard/members";
                  } catch (e) {
                    toast.error((e as Error).message || "Could not delete the member");
                  }
                }}
              >
                Delete member
              </button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
