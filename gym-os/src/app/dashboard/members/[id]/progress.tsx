"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { fmtDate } from "@/lib/gym-shared";
import { isAllowedImage, resizeToDataUrl } from "@/lib/image-resize";
import { confirmDialog } from "@/components/dialogs";
import { api, btnPrimary, Card, Field, inputCls } from "../../gym-ui";

// Body progress — naap jodo, weight ka graph, pehle/baad ki photo

export interface ProgressRow {
  id: string;
  date: string;
  weight: string | null;
  bodyFat: string | null;
  chest: string | null;
  waist: string | null;
  hips: string | null;
  biceps: string | null;
  thigh: string | null;
  photo: string | null;
  note: string | null;
}

const FIELDS = [
  ["weight", "Weight (kg)"],
  ["bodyFat", "Body fat %"],
  ["chest", "Chest (in)"],
  ["waist", "Waist (in)"],
  ["hips", "Hips (in)"],
  ["biceps", "Biceps (in)"],
  ["thigh", "Thigh (in)"],
] as const;

// Weight ka chhota line graph (SVG)
export function WeightChart({ rows }: { rows: { date: string; weight: string | null }[] }) {
  const pts = rows.filter((r) => r.weight).map((r) => ({ d: r.date, w: Number(r.weight) })).sort((a, b) => a.d.localeCompare(b.d));
  if (pts.length < 2) return <p className="text-sm text-gray-400">Add 2 or more weights to see the graph</p>;
  const W = 600, H = 160, P = 28;
  const min = Math.min(...pts.map((p) => p.w)) - 1;
  const max = Math.max(...pts.map((p) => p.w)) + 1;
  const x = (i: number) => P + (i * (W - 2 * P)) / (pts.length - 1);
  const y = (w: number) => H - P - ((w - min) * (H - 2 * P)) / (max - min || 1);
  const diff = Math.round((pts[pts.length - 1].w - pts[0].w) * 10) / 10;
  return (
    <div>
      <p className="text-sm mb-1">
        {pts[0].w} kg → <b>{pts[pts.length - 1].w} kg</b>{" "}
        <span className={diff <= 0 ? "text-emerald-600 font-semibold" : "text-orange-600 font-semibold"}>({diff > 0 ? "+" : ""}{diff} kg)</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-40" role="img" aria-label="Weight graph">
        <polyline fill="none" stroke="#1E6FD9" strokeWidth="3" points={pts.map((p, i) => `${x(i)},${y(p.w)}`).join(" ")} />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.w)} r="4" fill="#1E6FD9" />
            <text x={x(i)} y={y(p.w) - 8} fontSize="11" textAnchor="middle" fill="#374151">{p.w}</text>
            <text x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="#9CA3AF">{fmtDate(p.d).slice(0, 6)}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ProgressPanel({ memberId, rows, onChange }: { memberId: string; rows: ProgressRow[]; onChange: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const photos = rows.filter((r) => r.photo).sort((a, b) => a.date.localeCompare(b.date));

  const save = async () => {
    const body: Record<string, unknown> = { memberId, photo, note: v.note || null };
    if (v.date) body.date = v.date;
    for (const [k] of FIELDS) if (v[k]) body[k] = Number(v[k]);
    if (!FIELDS.some(([k]) => v[k]) && !photo) return toast.error("Enter at least one measurement");
    setSaving(true);
    try {
      await api("progress", { method: "POST", json: body });
      toast.success("Progress saved");
      setV({});
      setPhoto(null);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <Card title="Weight graph"><WeightChart rows={rows} /></Card>
      {photos.length >= 2 && (
        <Card title="Before / after">
          <div className="grid grid-cols-2 gap-3">
            {[photos[0], photos[photos.length - 1]].map((p, i) => (
              <div key={p.id} className="text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.photo!} alt="" className="w-full aspect-[3/4] object-cover rounded-lg" />
                <p className="text-xs text-gray-500 mt-1">{i === 0 ? "Before" : "Now"} · {fmtDate(p.date)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Add measurement">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Date"><input type="date" className={inputCls} value={v.date ?? ""} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
          {FIELDS.map(([k, label]) => (
            <Field key={k} label={label}><input type="number" step="0.1" className={inputCls} value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
            <Camera className="w-4 h-4" />{photo ? "Photo added ✓" : "Add photo"}
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f || !isAllowedImage(f)) return;
              setPhoto(await resizeToDataUrl(f, 600));
            }} />
          </label>
          <input className={`${inputCls} flex-1 min-w-[150px]`} placeholder="Note" value={v.note ?? ""} onChange={(e) => setV({ ...v, note: e.target.value })} />
          <button disabled={saving} onClick={save} className={btnPrimary}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </Card>
      {rows.length > 0 && (
        <Card title="History">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Date</th>{FIELDS.map(([k, l]) => <th key={k} className="py-1 px-1">{l.split(" ")[0]}</th>)}<th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="py-1.5 whitespace-nowrap">{fmtDate(r.date)}</td>
                    {FIELDS.map(([k]) => <td key={k} className="px-1">{r[k] ?? "-"}</td>)}
                    <td><button className="p-1 text-red-400" onClick={async () => {
                      if (!(await confirmDialog("Delete this entry?"))) return;
                      await api(`progress?id=${r.id}`, { method: "DELETE" }).catch(() => {});
                      onChange();
                    }}><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
