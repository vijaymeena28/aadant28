"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Star, Trash2, Trophy } from "lucide-react";
import { fmtDate } from "@/lib/gym-shared";
import { confirmDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, Card, Field, inputCls, Modal } from "../gym-ui";

// Leaderboard (attendance / weight loss / referral), challenges, member reviews

interface Leader {
  memberId: string;
  name: string;
  memberNo: number;
  value: number;
}

interface Data {
  attendance: Leader[];
  weight: Leader[];
  referrals: Leader[];
  challenges: { id: string; name: string; kind: string; target: string; startDate: string; endDate: string; reward: string | null; standings: Leader[] }[];
  reviews: { id: string; name: string | null; rating: number; comment: string | null; status: string; createdAt: string }[];
  rating: { avg: number; count: number };
}

const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`);

function Board({ rows, unit }: { rows: Leader[]; unit: string }) {
  if (!rows.length) return <p className="text-sm text-gray-400">No data yet</p>;
  return (
    <div>
      {rows.map((r, i) => (
        <Link key={r.memberId} href={`/dashboard/members/${r.memberId}`} className="flex items-center gap-2 py-1.5 border-b last:border-0 text-sm">
          <span className="w-7 text-center">{medal(i)}</span>
          <span className="flex-1 truncate">{r.name} <span className="text-gray-400">#{r.memberNo}</span></span>
          <b>{r.value} {unit}</b>
        </Link>
      ))}
    </div>
  );
}

const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const plus = (k: string, n: number) => new Date(new Date(`${k}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

export default function EngagePage() {
  const [d, setD] = useState<Data | null>(() => peekApi<Data>("engage"));
  const [form, setForm] = useState<{ name: string; kind: string; target: string; startDate: string; endDate: string; reward: string } | null>(null);

  const load = useCallback(() => {
    api<Data>("engage").then(setD).catch((e) => toast.error(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="max-w-5xl">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Leaderboard & reviews</h1>
        <button className={btnPrimary} onClick={() => setForm({ name: "30 day challenge", kind: "ATTENDANCE", target: "25", startDate: today(), endDate: plus(today(), 29), reward: "1 month free" })}><Trophy className="w-4 h-4" />New challenge</button>
      </div>
      <p className="text-sm text-gray-500 mb-4">Members see the leaderboard and challenges on their QR link — it keeps them coming.</p>

      {d && (
        <>
          {d.challenges.length > 0 && (
            <div className="grid md:grid-cols-2 gap-4 mb-4">
              {d.challenges.map((c) => {
                const live = c.endDate.slice(0, 10) >= today();
                return (
                  <Card key={c.id} title={<span>🏆 {c.name} {!live && <span className="text-xs text-gray-400">ended</span>}</span>} action={
                    <button className="p-1 text-red-400" onClick={async () => {
                      if (!(await confirmDialog("Delete this challenge?"))) return;
                      await api("engage", { method: "PATCH", json: { deleteChallenge: c.id } }).catch(() => {});
                      load();
                    }}><Trash2 className="w-4 h-4" /></button>
                  }>
                    <p className="text-xs text-gray-500 mb-2">
                      {c.kind === "ATTENDANCE" ? `Come ${Number(c.target)} times` : `Lose ${Number(c.target)} kg`} · {fmtDate(c.startDate)} – {fmtDate(c.endDate)}{c.reward ? ` · Prize: ${c.reward}` : ""}
                    </p>
                    <Board rows={c.standings.map((s) => ({ ...s, name: s.value >= Number(c.target) ? `${s.name} ✅` : s.name }))} unit={c.kind === "ATTENDANCE" ? "visits" : "kg"} />
                  </Card>
                );
              })}
            </div>
          )}
          <div className="grid md:grid-cols-3 gap-4 mb-4">
            <Card title="Most visits this month"><Board rows={d.attendance} unit="" /></Card>
            <Card title="Weight loss (30 days)"><Board rows={d.weight} unit="kg" /></Card>
            <Card title="Top referrers"><Board rows={d.referrals} unit="" /></Card>
          </div>
          <Card title={<span className="flex items-center gap-2"><Star className="w-4 h-4 text-yellow-500" />Reviews · {d.rating.avg.toFixed(1)} ★ ({d.rating.count})</span>}>
            <p className="text-xs text-gray-500 mb-2">4–5 star reviewers are sent to your Google review page. 1–3 star feedback comes only here, so you can fix it.</p>
            {d.reviews.length === 0 && <p className="text-sm text-gray-400">No reviews yet — put up the counter QR</p>}
            {d.reviews.map((r) => (
              <div key={r.id} className={`py-2 border-b last:border-0 ${r.status === "NEW" ? "bg-yellow-50/50 -mx-2 px-2 rounded" : ""}`}>
                <div className="flex items-center gap-2">
                  <span className={r.rating <= 3 ? "text-red-500" : "text-yellow-500"}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                  <span className="text-sm font-semibold">{r.name || "Member"}</span>
                  <span className="text-xs text-gray-400">{fmtDate(r.createdAt)}</span>
                  {r.status === "NEW" && <button className="ml-auto text-xs text-[#1E6FD9]" onClick={async () => { await api("engage", { method: "PATCH", json: { reviewId: r.id } }).catch(() => {}); load(); }}>Mark seen</button>}
                </div>
                {r.comment && <p className="text-sm text-gray-700 mt-0.5">{r.comment}</p>}
              </div>
            ))}
          </Card>
        </>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title="New challenge">
        {form && (
          <div className="space-y-3">
            <Field label="Name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select className={inputCls} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                  <option value="ATTENDANCE">Most visits</option>
                  <option value="WEIGHT_LOSS">Weight loss</option>
                </select>
              </Field>
              <Field label={form.kind === "ATTENDANCE" ? "Target visits" : "Target kg"}><input type="number" className={inputCls} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></Field>
              <Field label="Start"><input type="date" className={inputCls} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
              <Field label="End"><input type="date" className={inputCls} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
            </div>
            <Field label="Prize"><input className={inputCls} value={form.reward} onChange={(e) => setForm({ ...form, reward: e.target.value })} /></Field>
            <button className={`${btnPrimary} w-full`} onClick={async () => {
              try {
                await api("engage", { method: "POST", json: { ...form, target: Number(form.target), reward: form.reward || null } });
                setForm(null);
                load();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}>Start challenge</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
