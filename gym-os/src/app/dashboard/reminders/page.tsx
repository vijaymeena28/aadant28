"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BellRing, Check, MessageCircle, Settings2, Smartphone, Undo2 } from "lucide-react";
import { fmtDate, REMIND_DEFAULT_AFTER, REMIND_DEFAULT_BEFORE, reminderText, waLink } from "@/lib/gym-shared";
import { api, peekApi, btnPrimary, btnSoft, Card, Field, inputCls } from "../gym-ui";

// Aaj ke renewal reminders — owner ke apne WhatsApp se ek-ek tap (free). Bhejte hi ✓, kal dobara nahi aata.
// Jinhone member page pe "Reminder on" kiya, unke phone pe subah 10 baje apne aap notification bhi jaata hai.

interface Row {
  memberId: string;
  membershipId: string;
  memberNo: number;
  name: string;
  phone: string;
  planName: string;
  endDate: string;
  daysLeft: number;
  offset: number;
  link: string;
  whatsappSent: boolean;
  pushSent: boolean;
  hasPush: boolean;
}

interface Data {
  rows: Row[];
  gymName: string;
  sentToday: number;
  canEdit: boolean;
  settings: { remindBefore: number[]; remindAfter: number[]; remindText: string | null; remindTextAfter: string | null; renewalOffer: string | null };
}

const stageLabel = (offset: number) =>
  offset > 1 ? `${offset} days before` : offset === 1 ? "1 day before" : offset === 0 ? "Ends today" : `${-offset} day${offset === -1 ? "" : "s"} after it ended`;

export default function RemindersPage() {
  const [d, setD] = useState<Data | null>(() => peekApi<Data>("reminders"));
  const [showSettings, setShowSettings] = useState(false);

  const load = useCallback(async () => {
    try {
      setD(await api<Data>("reminders"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const textFor = useCallback(
    (r: Row) =>
      reminderText(
        { name: r.name, gym: d?.gymName ?? "our gym", daysLeft: r.daysLeft, endDate: r.endDate, plan: r.planName, link: r.link, offer: d?.settings.renewalOffer },
        { before: d?.settings.remindText, after: d?.settings.remindTextAfter }
      ),
    [d]
  );

  const mark = async (r: Row, undo = false) => {
    setD((x) => x && { ...x, rows: x.rows.map((y) => (y.membershipId === r.membershipId ? { ...y, whatsappSent: !undo } : y)), sentToday: x.sentToday + (undo ? -1 : 1) });
    try {
      await api("reminders", { method: "POST", json: { membershipId: r.membershipId, offset: r.offset, undo } });
    } catch (e) {
      toast.error((e as Error).message);
      load();
    }
  };

  // WhatsApp khulna click ke andar hi (warna phone popup rok deta hai)
  const send = (r: Row) => {
    window.open(waLink(r.phone, textFor(r)), "_blank");
    mark(r);
  };

  const pending = useMemo(() => d?.rows.filter((r) => !r.whatsappSent) ?? [], [d]);
  const groups = useMemo(() => {
    const m = new Map<number, Row[]>();
    for (const r of d?.rows ?? []) m.set(r.offset, [...(m.get(r.offset) ?? []), r]);
    return [...m.entries()].sort((a, b) => (a[0] >= 0 ? 0 : 1) - (b[0] >= 0 ? 0 : 1) || Math.abs(a[0]) - Math.abs(b[0]));
  }, [d]);

  if (!d) return <div className="h-40 bg-white rounded-xl border animate-pulse max-w-4xl" />;
  const phoneOn = d.rows.filter((r) => r.hasPush).length;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h1 className="text-2xl font-bold text-gray-900">Renewal reminders</h1>
        {d.canEdit && <button className={btnSoft} onClick={() => setShowSettings((v) => !v)}><Settings2 className="w-4 h-4" />Days & message</button>}
      </div>
      <p className="text-sm text-gray-500 mb-4">
        Members whose plan ends soon or has ended. Tap <b>Send</b> — your WhatsApp opens with the message ready, just press send. Free, from your own number.
        Sent ones get ✓ and won&apos;t come back tomorrow. Renewed members drop off the list by themselves.
      </p>

      {showSettings && <ReminderSettings d={d} onSaved={() => { setShowSettings(false); load(); }} />}

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-amber-50 rounded-xl p-3"><p className="text-xs text-amber-700">To send today</p><p className="text-2xl font-bold text-amber-700">{pending.length}</p></div>
        <div className="bg-emerald-50 rounded-xl p-3"><p className="text-xs text-emerald-700">Sent today</p><p className="text-2xl font-bold text-emerald-700">{d.sentToday}</p></div>
        <div className="bg-violet-50 rounded-xl p-3"><p className="text-xs text-violet-700">Phone reminders on</p><p className="text-2xl font-bold text-violet-700">{phoneOn}</p></div>
      </div>

      {pending.length > 0 && (
        <button className={`${btnPrimary} w-full !py-3 !text-base mb-4 !bg-[#25D366] hover:!bg-[#1ebe5b]`} onClick={() => send(pending[0])}>
          <MessageCircle className="w-5 h-5" />Send next on WhatsApp — {pending[0].name} ({pending.length} left)
        </button>
      )}

      {d.rows.length === 0 && (
        <Card><div className="text-center py-8 text-gray-500"><BellRing className="w-10 h-10 mx-auto text-gray-300 mb-2" />No reminders today. 🎉</div></Card>
      )}

      <div className="space-y-4">
        {groups.map(([offset, rows]) => (
          <Card key={offset} title={`${stageLabel(offset)} (${rows.length})`}>
            {rows.map((r) => (
              <div key={r.membershipId} className={`flex flex-wrap items-center gap-2 py-2.5 border-b last:border-0 ${r.whatsappSent ? "opacity-60" : ""}`}>
                <div className="flex-1 min-w-[180px]">
                  <Link href={`/dashboard/members/${r.memberId}`} className="font-semibold text-gray-900">{r.name} <span className="text-xs text-gray-400 font-normal">#{r.memberNo}</span></Link>
                  <p className="text-xs text-gray-500">{r.planName} · {r.daysLeft >= 0 ? "ends" : "ended"} {fmtDate(r.endDate)} · {r.phone}</p>
                </div>
                {r.pushSent ? (
                  <span className="text-[11px] font-semibold text-violet-700 bg-violet-50 rounded-full px-2 py-0.5 inline-flex items-center gap-1"><Smartphone className="w-3 h-3" />Phone notified</span>
                ) : r.hasPush ? (
                  <span className="text-[11px] font-semibold text-violet-700 bg-violet-50 rounded-full px-2 py-0.5 inline-flex items-center gap-1"><Smartphone className="w-3 h-3" />Reminders on</span>
                ) : null}
                {r.whatsappSent ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1"><Check className="w-4 h-4" />Sent</span>
                    <button className="p-1.5 text-gray-400" title="Not sent — undo" onClick={() => mark(r, true)}><Undo2 className="w-4 h-4" /></button>
                    <button className="text-xs text-gray-500 underline" onClick={() => window.open(waLink(r.phone, textFor(r)), "_blank")}>Again</button>
                  </span>
                ) : (
                  <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-white text-sm font-semibold" onClick={() => send(r)}>
                    <MessageCircle className="w-4 h-4" />Send
                  </button>
                )}
              </div>
            ))}
          </Card>
        ))}
      </div>

      <p className="text-xs text-gray-400 mt-4">
        Tip: ask members to tap &quot;Turn on reminders&quot; on their member page (QR / link) — then their phone gets the reminder by itself every morning, no WhatsApp needed.
      </p>
    </div>
  );
}

const parseDays = (s: string, min: number, max: number) =>
  [...new Set(s.split(/[^\d]+/).filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n >= min && n <= max))].slice(0, 6);

function ReminderSettings({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const [before, setBefore] = useState(d.settings.remindBefore.join(", "));
  const [after, setAfter] = useState(d.settings.remindAfter.join(", "));
  const [text, setText] = useState(d.settings.remindText ?? "");
  const [textAfter, setTextAfter] = useState(d.settings.remindTextAfter ?? "");
  const [saving, setSaving] = useState(false);
  const sample = { name: "Rahul Sharma", gym: d.gymName, plan: "Quarterly", link: "aadant28.in/gym/m/…", offer: d.settings.renewalOffer };
  const b = parseDays(before, 0, 60);
  const a = parseDays(after, 1, 365);
  return (
    <Card title="Reminder days & message" className="mb-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Days BEFORE plan ends (0 = last day)" hint={b.length ? `Will remind: ${b.sort((x, y) => y - x).map((x) => (x ? `${x} days before` : "last day")).join(", ")}` : "No reminders before"}>
          <input className={inputCls} value={before} onChange={(e) => setBefore(e.target.value)} placeholder="7, 3, 0" />
        </Field>
        <Field label="Days AFTER it ended (if not renewed)" hint={a.length ? `Will remind: ${a.sort((x, y) => x - y).map((x) => `${x} day${x === 1 ? "" : "s"} after`).join(", ")}` : "No reminders after"}>
          <input className={inputCls} value={after} onChange={(e) => setAfter(e.target.value)} placeholder="1, 7, 30" />
        </Field>
        <Field label="Message before it ends (leave empty for default)">
          <textarea rows={4} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder={REMIND_DEFAULT_BEFORE} />
        </Field>
        <Field label="Message after it ended (leave empty for default)">
          <textarea rows={4} className={inputCls} value={textAfter} onChange={(e) => setTextAfter(e.target.value)} placeholder={REMIND_DEFAULT_AFTER} />
        </Field>
      </div>
      <p className="text-xs text-gray-500 mt-2">You can use: {"{name} {gym} {when} {date} {plan} {link}"} — Hindi / Hinglish is fine.</p>
      <div className="grid sm:grid-cols-2 gap-3 mt-3">
        <pre className="whitespace-pre-wrap text-xs bg-[#E7FFDB] rounded-lg p-3 font-sans">{reminderText({ ...sample, daysLeft: 3, endDate: "2026-11-02" }, { before: text })}</pre>
        <pre className="whitespace-pre-wrap text-xs bg-[#E7FFDB] rounded-lg p-3 font-sans">{reminderText({ ...sample, daysLeft: -7, endDate: "2026-10-23" }, { after: textAfter })}</pre>
      </div>
      <button
        disabled={saving}
        className={`${btnPrimary} mt-3`}
        onClick={async () => {
          setSaving(true);
          try {
            await api("settings", { method: "PATCH", json: { remindBefore: b, remindAfter: a, remindText: text.trim() || null, remindTextAfter: textAfter.trim() || null } });
            toast.success("Reminder settings saved");
            onSaved();
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      >
        {saving ? "Saving…" : "Save"}
      </button>
    </Card>
  );
}
