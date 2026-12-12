"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { LogOut, ScanLine, Trash2 } from "lucide-react";
import { fmtTime } from "@/lib/gym-shared";
import { usePolling } from "@/lib/use-polling";
import { api, peekApi, btnPrimary, Card, inputCls } from "../gym-ui";

interface Row {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  source: string;
  member: { id: string; name: string; memberNo: number; phone: string };
}

const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export default function AttendancePage() {
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<Row[] | null>(() => peekApi<{ rows: Row[] }>(`attendance?date=${today()}`)?.rows ?? null);
  const [hours, setHours] = useState<number[]>(() => peekApi<{ hours: number[] }>(`attendance?date=${today()}`)?.hours ?? []);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api<{ rows: Row[]; hours: number[] }>(`attendance?date=${date}`).then((d) => {
      setRows(d.rows);
      setHours(d.hours);
    }).catch((e) => toast.error(e.message));
  }, [date]);
  useEffect(load, [load]);
  // Gate QR se aane wale bhi dikhte rahein
  usePolling(load, 20000);

  const checkIn = async () => {
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await api<{ already: boolean; status: string; daysLeft: number | null; dues: number; name: string }>("attendance", { method: "POST", json: { query: q } });
      if (r.already) toast.info(`${r.name} — already checked in today`);
      else toast.success(`${r.name} checked in ✅`);
      if (r.status !== "ACTIVE") toast.warning(`${r.name}: plan ${r.status === "EXPIRED" ? "expired" : r.status.toLowerCase()} — please renew`);
      else if (r.daysLeft !== null && r.daysLeft <= 5) toast.warning(`${r.name}: plan ends in ${r.daysLeft} days`);
      if (r.dues > 0) toast.warning(`${r.name}: ₹${Math.round(r.dues)} pending`);
      setQ("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };

  const max = Math.max(1, ...hours);
  const peak = hours.indexOf(Math.max(...hours));
  const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "a" : "p"}`;

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Attendance</h1>

      <Card className="mb-4">
        <div className="flex gap-2 pt-4">
          <input
            ref={input}
            className={inputCls}
            placeholder="Member no or mobile — press Enter"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && checkIn()}
            inputMode="numeric"
            autoFocus
          />
          <button disabled={busy} onClick={checkIn} className={btnPrimary}><ScanLine className="w-4 h-4" />Check-in</button>
        </div>
        <p className="text-xs text-gray-400 mt-2">Members can also check in themselves by scanning the <Link href="/dashboard/qr" className="text-[#1E6FD9]">counter / gate QR</Link>.</p>
      </Card>

      <div className="flex items-center gap-2 mb-3">
        <input type="date" className={`${inputCls} max-w-[180px]`} value={date} onChange={(e) => setDate(e.target.value)} />
        <span className="text-sm text-gray-600"><b>{rows?.length ?? 0}</b> came</span>
      </div>

      <Card title={`Check-ins`} className="mb-4">
        {rows?.length === 0 && <p className="text-sm text-gray-400 py-3">Nobody yet</p>}
        {rows?.map((r) => (
          <div key={r.id} className="flex items-center gap-2 py-2 border-b last:border-0">
            <Link href={`/dashboard/members/${r.member.id}`} className="flex-1 min-w-0">
              <span className="text-sm font-semibold">{r.member.name}</span> <span className="text-xs text-gray-400">#{r.member.memberNo}</span>
              <span className="block text-xs text-gray-500">
                In {fmtTime(r.checkInAt)}{r.checkOutAt && ` · Out ${fmtTime(r.checkOutAt)}`} · {r.source === "QR" ? "QR scan" : "Desk"}
              </span>
            </Link>
            {!r.checkOutAt && (
              <button className="p-1.5 text-gray-500" title="Check out" onClick={async () => { await api("attendance", { method: "PATCH", json: { id: r.id, action: "out" } }).catch(() => {}); load(); }}><LogOut className="w-4 h-4" /></button>
            )}
            <button className="p-1.5 text-red-400" title="Remove" onClick={async () => { await api("attendance", { method: "PATCH", json: { id: r.id, action: "delete" } }).catch(() => {}); load(); }}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </Card>

      <Card title={<span>Peak hours <span className="text-xs text-gray-400 font-normal">last 30 days{hours.some(Boolean) && ` · busiest ${hourLabel(peak)}`}</span></span>}>
        <div className="flex items-end gap-0.5 h-32 pt-2">
          {hours.map((n, h) => (
            <div key={h} className="flex-1 flex flex-col items-center justify-end h-full" title={`${hourLabel(h)}: ${n}`}>
              <div className={`w-full rounded-t ${h === peak && n ? "bg-[#1E6FD9]" : "bg-blue-200"}`} style={{ height: `${(n / max) * 100}%`, minHeight: n ? 2 : 0 }} />
              <span className="text-[9px] text-gray-400 mt-0.5">{h % 3 === 0 ? hourLabel(h) : ""}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
